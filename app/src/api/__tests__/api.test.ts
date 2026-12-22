import fs from 'fs';
import path from 'path';

import * as api from '@/api';
import { apiConfig } from '@/api/config';
import {
  ADVICE_CODES,
  CONTACT_STATUSES,
  DECISIONS,
  LEVELED_READINGS,
  LIKELY_SOURCES,
  POLLUTION_CLASSES,
  READING_LEVELS,
  REASON_CODES,
} from '@/api/types';

// EXPO_PUBLIC_* values are inlined at build time (also under Jest), so tests switch modes via apiConfig().
jest.mock('@/api/config', () => ({ apiConfig: jest.fn() }));
const setConfig = (useMock: boolean, baseUrl = 'http://api.test') =>
  jest.mocked(apiConfig).mockReturnValue({ useMock, baseUrl, deviceId: 'nafas-sim-01' });

const EXAMPLES = path.resolve(__dirname, '../../../../contract/api-examples');
const readExample = (file: string) => JSON.parse(fs.readFileSync(path.join(EXAMPLES, file), 'utf8'));

afterEach(() => {
  jest.restoreAllMocks();
  api.setAuthToken(null);
});

describe('mock mode (EXPO_PUBLIC_USE_MOCK=true)', () => {
  beforeEach(() => setConfig(true));

  it.each([
    ['getHistory', () => api.getHistory('nafas-sim-01'), 'history.json'],
    ['getEvent', () => api.getEvent('evt-20261207-2015'), 'event.json'],
    ['getContacts', () => api.getContacts(), 'contacts.json'],
    ['login', () => api.login({ email: 'a@example.com', password: 'x' }), 'auth-login.json'],
    ['updateProfile', () => api.updateProfile({ condition: 'asthma' }), 'me.json'],
    ['getDevice', () => api.getDevice('nafas-sim-01'), 'device.json'],
    ['addDevice', () => api.addDevice({ device_id: 'nafas-sim-01', name: 'Bedroom', mode: 'room' }), 'device.json'],
  ])('%s returns the contract example', async (_name, call, file) => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    expect(await call()).toEqual(readExample(file));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['Leave', 'device-state.json'],
    ['Careful', 'device-state-careful.json'],
    ['Stay', 'device-state-stay.json'],
  ] as const)('getDeviceState returns the %s example (dev scenario switch)', async (scenario, file) => {
    api.setMockScenario(scenario);
    const fetchSpy = jest.spyOn(global, 'fetch');
    const { updated_at, ...rest } = await api.getDeviceState('nafas-sim-01');
    const { updated_at: _exampleTime, ...expected } = readExample(file);
    expect(rest).toEqual(expected);
    expect(fetchSpy).not.toHaveBeenCalled();
    // Mock pretends the device reports every 30 s: updated_at is recent and on a 30 s boundary.
    const t = Date.parse(updated_at);
    expect(Date.now() - t).toBeLessThan(30_000);
    expect(t % 30_000).toBe(0);
  });

  it('defaults to the Leave scenario (device-state.json)', () => {
    jest.isolateModules(() => {
      expect(require('@/api/mock').getMockScenario()).toBe('Leave');
    });
  });

  it('sendAnswer echoes the label and device on top of answer.json', async () => {
    const saved = await api.sendAnswer('NF-1', { label: 'dust', note: null });
    expect(saved).toMatchObject({ ...readExample('answer.json'), label: 'dust', device_id: 'NF-1', answered_at: expect.any(String) });
  });

  it('acknowledgeAlert returns event-ok.json for that event', async () => {
    expect(await api.acknowledgeAlert('evt-20261207-2015')).toMatchObject({ ...readExample('event-ok.json'), acknowledged_at: expect.any(String) });
  });

  it('getHistory moves history.json to the requested day', async () => {
    const day = await api.getHistory('NF-1', '2026-12-03');
    expect(day.date).toBe('2026-12-03');
    expect(day.events.map((e) => e.started_at.slice(0, 10))).toEqual(['2026-12-03', '2026-12-03', '2026-12-03']);
  });

  it('getEvent returns event.json for its id and a matching event for the others', async () => {
    expect(await api.getEvent('evt-20261207-2015')).toEqual(readExample('event.json'));
    const stay = await api.getEvent('evt-20261207-0810');
    expect(stay).toMatchObject({ id: 'evt-20261207-0810', decision: 'Stay', type: 'clean', reason_code: 'air_clean', advice_code: 'none_needed' });
    expect(stay.levels.pm25).toBe('good');
  });

  describe('getHistorySummary', () => {
    beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-07T21:00:00+03:00'), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] }));
    afterEach(() => jest.useRealTimers());

    it('this week is history-summary.json', async () => {
      const { previous, ...week } = await api.getHistorySummary('week');
      const { previous: examplePrevious, ...expected } = readExample('history-summary.json');
      expect(week).toEqual(expected);
      expect(previous?.range).toEqual(examplePrevious.range);
    });

    it('today has every event, like history.json', async () => {
      const day = await api.getHistorySummary('day');
      expect(day.range).toEqual({ from: '2026-12-07', to: '2026-12-07' });
      expect(day.events).toEqual([...readExample('history.json').events].reverse());
      expect(day.counts).toEqual({ Stay: 1, Careful: 1, Leave: 1 });
      expect(day.previous?.range).toEqual({ from: '2026-12-06', to: '2026-12-06' });
    });

    it('a past day or range ends on the requested day, never after today', async () => {
      expect((await api.getHistorySummary('month', '2026-11-30')).range).toEqual({ from: '2026-11-01', to: '2026-11-30' });
      expect((await api.getHistorySummary('week', '2027-01-01')).range.to).toBe('2026-12-07');
    });

    it('year and all count by month and list Leave events only', async () => {
      const all = await api.getHistorySummary('all');
      expect(all.range.from).toBe('2026-03-03');
      expect(all.previous).toBeNull();
      expect(all.buckets.unit).toBe('month');
      expect(all.buckets.items[0].start).toBe('2026-03-01');
      expect(all.events.every((e) => e.decision === 'Leave')).toBe(true);
      expect(all.buckets.items.reduce((n, b) => n + b.Leave, 0)).toBe(all.counts.Leave);
      expect(Object.values(all.hours).reduce((a, b) => a + b, 0)).toBeCloseTo(api.MOCK_HISTORY_DAYS * 24);
    });

    it('any listed event opens', async () => {
      const month = await api.getHistorySummary('month');
      const old = month.events[month.events.length - 1];
      expect(await api.getEvent(old.id)).toMatchObject({ id: old.id, decision: old.decision, type: old.type });
    });
  });

  it('sendFeedback echoes the verdict on top of feedback.json', async () => {
    expect(await api.sendFeedback('evt-1', { correct: false, label: 'dust' })).toMatchObject({ event_id: 'evt-1', correct: false, label: 'dust', answered_at: expect.any(String) });
  });

  it('addContact keeps the new contact (pending) for later getContacts calls', async () => {
    api.resetMockContacts();
    const saved = await api.addContact({ name: 'Mariam', relation: 'other', relation_label: 'Aunt', phone: '+97333000004', email: null });
    expect(saved).toMatchObject({ name: 'Mariam', phone: '+97333000004', email: null, relation: 'other', relation_label: 'Aunt', status: 'pending' });
    expect((await api.getContacts()).contacts.map((c) => c.name)).toEqual(['Fatima', 'Ali', 'Noor', 'Hassan', 'Mariam']);
    api.resetMockContacts();
  });

  it('sendSos returns sos.json for the device', async () => {
    expect(await api.sendSos({ device_id: 'NF-1' })).toMatchObject({ ...readExample('sos.json'), device_id: 'NF-1', sent_at: expect.any(String) });
  });

  it('echoes the request on top of the example for writes', async () => {
    expect((await api.updateProfile({ condition: 'child' })).condition).toBe('child');
  });

  it('returns a copy, not the shared example', async () => {
    api.setMockScenario('Leave');
    const a = await api.getDeviceState('x');
    a.decision = 'Stay';
    expect((await api.getDeviceState('x')).decision).toBe(readExample('device-state.json').decision);
  });
});

describe('live mode (EXPO_PUBLIC_USE_MOCK=false)', () => {
  beforeEach(() => setConfig(false));

  const okResponse = (body: unknown) =>
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => body } as Response);

  it('calls GET /devices/{id}/state on the configured base URL', async () => {
    const fetchSpy = okResponse({ decision: 'Stay' });
    await api.getDeviceState('nafas sim/01');
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://api.test/devices/nafas%20sim%2F01/state',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('asks for the history summary by period and end day', async () => {
    const fetchSpy = okResponse({});
    await api.getHistorySummary('week');
    await api.getHistorySummary('month', '2026-11-30');
    expect(fetchSpy.mock.calls.map((c) => c[0])).toEqual(['http://api.test/history/summary?period=week', 'http://api.test/history/summary?period=month&end=2026-11-30']);
  });

  it('passes the history date as a query parameter', async () => {
    const fetchSpy = okResponse({});
    await api.getHistory('nafas-sim-01', '2026-12-07');
    expect(fetchSpy.mock.calls[0][0]).toBe('http://api.test/devices/nafas-sim-01/history?date=2026-12-07');
  });

  it('sends the login token on later calls', async () => {
    const fetchSpy = okResponse(readExample('auth-login.json'));
    await api.login({ email: 'a@example.com', password: 'secret123' });
    await api.getContacts();
    const headers = (fetchSpy.mock.calls[1][1] as RequestInit).headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer mock-token-not-a-real-secret');
  });

  it.each([
    ['PUT', '/me/profile', () => api.updateProfile({ condition: 'copd' }), { condition: 'copd' }],
    ['POST', '/devices/nafas-sim-01/answers', () => api.sendAnswer('nafas-sim-01', { label: 'unsure', note: null }), { label: 'unsure', note: null }],
    ['POST', '/devices', () => api.addDevice({ device_id: 'NF-2048-BH', name: 'Majlis', mode: 'on_the_go' }), { device_id: 'NF-2048-BH', name: 'Majlis', mode: 'on_the_go' }],
    ['POST', '/sos', () => api.sendSos({ device_id: 'nafas-sim-01' }), { device_id: 'nafas-sim-01' }],
    ['POST', '/contacts', () => api.addContact({ name: 'Mariam', relation: 'other', relation_label: 'Aunt', phone: '+97333000004', email: null }), { name: 'Mariam', relation: 'other', relation_label: 'Aunt', phone: '+97333000004', email: null }],
    ['POST', '/events/evt-1/feedback', () => api.sendFeedback('evt-1', { correct: true, label: null }), { correct: true, label: null }],
  ] as const)('%s %s sends the request body', async (method, path, call, body) => {
    const fetchSpy = okResponse({});
    await call();
    expect(fetchSpy).toHaveBeenCalledWith(`http://api.test${path}`, expect.objectContaining({ method, body: JSON.stringify(body) }));
  });

  it('POST /events/{id}/ok has no body', async () => {
    const fetchSpy = okResponse({});
    await api.acknowledgeAlert('evt-1');
    expect(fetchSpy).toHaveBeenCalledWith('http://api.test/events/evt-1/ok', expect.objectContaining({ method: 'POST', body: undefined }));
  });

  it('throws ApiError when the base URL is missing', async () => {
    setConfig(false, '');
    await expect(api.getContacts()).rejects.toMatchObject({ name: 'ApiError', status: null });
  });

  it('throws ApiError with the HTTP status on failure', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503 } as Response);
    await expect(api.getContacts()).rejects.toMatchObject({ name: 'ApiError', status: 503 });
  });
});

describe('contract examples use the agreed values', () => {
  const state = readExample('device-state.json');
  const stay = readExample('device-state-stay.json');
  const careful = readExample('device-state-careful.json');
  const history = readExample('history.json');
  const event = readExample('event.json');

  it('decisions are Stay / Careful / Leave', () => {
    for (const d of [state.decision, stay.decision, careful.decision, event.decision, history.summary.most_of_day, ...history.events.map((e: { decision: string }) => e.decision)]) {
      expect(DECISIONS).toContain(d);
    }
    expect(Object.keys(history.summary.counts).sort()).toEqual([...DECISIONS].sort());
  });

  it('the three Home examples cover Stay, Careful and Leave', () => {
    expect([stay.decision, careful.decision, state.decision]).toEqual(['Stay', 'Careful', 'Leave']);
  });

  it('Careful and Leave carry their open event; Stay has none', () => {
    expect(stay.event_id).toBeNull();
    expect(typeof careful.event_id).toBe('string');
    expect(state.event_id).toBe(event.id);
  });

  it('pollution types are clean / dust / smoke / smell / stuffy', () => {
    for (const t of [state.type, stay.type, careful.type, event.type, ...history.events.map((e: { type: string }) => e.type)]) {
      expect(POLLUTION_CLASSES).toContain(t);
    }
  });

  it('simulated data is labelled', () => {
    expect(state.simulated).toBe(true);
    expect(stay.simulated).toBe(true);
    expect(careful.simulated).toBe(true);
    expect(event.simulated).toBe(true);
    expect(history.simulated).toBe(true);
    history.events.forEach((e: { simulated: boolean }) => expect(e.simulated).toBe(true));
  });

  it('contact status is pending, confirmed or opted_out, and the example shows all three', () => {
    const statuses = readExample('contacts.json').contacts.map((c: { status: string }) => c.status);
    statuses.forEach((status: string) => expect(CONTACT_STATUSES).toContain(status));
    expect([...new Set(statuses)].sort()).toEqual([...CONTACT_STATUSES].sort());
  });

  it.each([
    ['device-state.json', state],
    ['device-state-stay.json', stay],
    ['device-state-careful.json', careful],
    ['event.json', event],
  ])('%s has known reason/advice codes with English fallbacks', (_file, a) => {
    expect(REASON_CODES).toContain(a.reason_code);
    expect(ADVICE_CODES).toContain(a.advice_code);
    expect(typeof a.reason).toBe('string');
    expect(typeof a.advice).toBe('string');
  });

  it.each([
    ['device-state.json', state],
    ['device-state-stay.json', stay],
    ['device-state-careful.json', careful],
    ['event.json', event],
  ])('%s has a level and rising flag for pm25, voc and co2', (_file, a) => {
    expect(Object.keys(a.levels).sort()).toEqual([...LEVELED_READINGS].sort());
    expect(Object.keys(a.rising).sort()).toEqual([...LEVELED_READINGS].sort());
    for (const r of LEVELED_READINGS) {
      expect(READING_LEVELS).toContain(a.levels[r]);
      expect(typeof a.rising[r]).toBe('boolean');
    }
  });

  it('likely_source is null or a known source', () => {
    for (const x of [state, stay, careful, event, ...history.events]) {
      expect('likely_source' in x).toBe(true);
      if (x.likely_source !== null) expect(LIKELY_SOURCES).toContain(x.likely_source);
    }
  });

  // Thresholds from contract/api-examples/README.md. The API sets levels; this keeps the examples honest.
  const expectedLevel: Record<'pm25' | 'voc' | 'co2', (v: number) => string> = {
    co2: (v) => (v < 1000 ? 'good' : v <= 1500 ? 'moderate' : 'high'),
    pm25: (v) => (v <= 35 ? 'good' : v <= 75 ? 'moderate' : 'high'),
    voc: (v) => (v <= 150 ? 'good' : v <= 250 ? 'moderate' : 'high'),
  };

  it.each([
    ['device-state.json', state],
    ['device-state-stay.json', stay],
    ['device-state-careful.json', careful],
    ['event.json', event],
  ])('%s levels match the thresholds', (_file, a) => {
    for (const r of LEVELED_READINGS) expect(a.levels[r]).toBe(expectedLevel[r](a.readings[r]));
  });
});
