/**
 * The only way screens get data. Screens never call fetch directly.
 * EXPO_PUBLIC_USE_MOCK=true → contract/api-examples; false → EXPO_PUBLIC_API_BASE_URL.
 */
import { apiConfig } from './config';
import { request, setAuthToken } from './http';
import { mock, mockAddContact, mockContacts, mockSettings, mockDeviceState, mockEvent, mockHistory, mockHistorySummary, mockWith } from './mock';
import type { AlertAck, AddDeviceRequest, AnswerRequest, SavedAnswer, AuthSession, Contact, ContactList, Device, DeviceState, EventDetail, Feedback, FeedbackRequest, History, HistorySummary, LoginRequest, NewContact, ProfileUpdate, Settings, SosRequest, SosSent, SummaryPeriod, User } from './types';

export { ApiError, setAuthToken } from './http';
export { getMockScenario, MOCK_HISTORY_DAYS, resetMockContacts, resetMockSettings, setMockScenario } from './mock';
export * from './types';

const id = encodeURIComponent;
const useMock = () => apiConfig().useMock;

/** GET /devices/{id}/state — Home polls this every 3 s. Mock: the scenario picked in Settings → Developer. */
export function getDeviceState(deviceId: string): Promise<DeviceState> {
  return useMock() ? mockDeviceState() : request('GET', `/devices/${id(deviceId)}/state`);
}

/** GET /devices/{id}/history?date=YYYY-MM-DD — one local day; today when date is omitted. */
export function getHistory(deviceId: string, date?: string): Promise<History> {
  if (useMock()) return mockHistory(date);
  const query = date ? `?date=${id(date)}` : '';
  return request('GET', `/devices/${id(deviceId)}/history${query}`);
}

/** GET /history/summary?period=…&end=YYYY-MM-DD — statistics for History and the doctor report; end defaults to today. */
export function getHistorySummary(period: SummaryPeriod, end?: string): Promise<HistorySummary> {
  if (useMock()) return mockHistorySummary(period, end);
  const query = `?period=${period}${end ? `&end=${id(end)}` : ''}`;
  return request('GET', `/history/summary${query}`);
}

/** GET /events/{id} */
export function getEvent(eventId: string): Promise<EventDetail> {
  return useMock() ? mockEvent(eventId) : request('GET', `/events/${id(eventId)}`);
}

/** GET /contacts */
export function getContacts(): Promise<ContactList> {
  return useMock() ? mockContacts() : request('GET', '/contacts');
}

/** POST /contacts — the contact gets an SMS and is pending until they confirm. */
export function addContact(body: NewContact): Promise<Contact> {
  if (useMock()) return mockAddContact(body);
  return request('POST', '/contacts', body);
}

/** POST /contacts/{id}/resend — sends the confirmation SMS again. */
export async function resendContactSms(contactId: string): Promise<Contact> {
  if (useMock()) {
    const found = (await mockContacts()).contacts.find((c) => c.id === contactId);
    return found ?? mockWith('contact', { id: contactId });
  }
  return request('POST', `/contacts/${id(contactId)}/resend`);
}

/** POST /auth/login — stores the token for later calls. */
export async function login(credentials: LoginRequest): Promise<AuthSession> {
  const session = useMock() ? await mock('authLogin') : await request<AuthSession>('POST', '/auth/login', credentials);
  setAuthToken(session.access_token);
  return session;
}

/** POST /auth/register — same response as login. */
export async function register(credentials: LoginRequest): Promise<AuthSession> {
  const session = useMock() ? await mock('authLogin') : await request<AuthSession>('POST', '/auth/register', credentials);
  setAuthToken(session.access_token);
  return session;
}

/** PUT /me/profile — the condition sets how early Nafas warns. */
export function updateProfile(profile: ProfileUpdate): Promise<User> {
  return useMock() ? mockWith('me', profile) : request('PUT', '/me/profile', profile);
}

/** POST /devices — links the device to the signed-in user. */
export function addDevice(body: AddDeviceRequest): Promise<Device> {
  if (useMock()) return mockWith('device', { id: body.device_id, name: body.name, mode: body.mode });
  return request('POST', '/devices', body);
}

/** GET /devices/{id} — name, mode, online, simulated (Settings → Device). */
export function getDevice(deviceId: string): Promise<Device> {
  return useMock() ? mock('device') : request('GET', `/devices/${id(deviceId)}`);
}

/** POST /devices/{id}/answers — "What do you see or smell?"; each answer becomes a training label. */
export function sendAnswer(deviceId: string, body: AnswerRequest): Promise<SavedAnswer> {
  if (useMock()) return mockWith('answer', { ...body, device_id: deviceId, answered_at: new Date().toISOString() });
  return request('POST', `/devices/${id(deviceId)}/answers`, body);
}

/** POST /events/{id}/ok — "I'm OK" on the serious alert; stops the countdown to contacts. */
export function acknowledgeAlert(eventId: string): Promise<AlertAck> {
  if (useMock()) return mockWith('eventOk', { event_id: eventId, acknowledged_at: new Date().toISOString() });
  return request('POST', `/events/${id(eventId)}/ok`);
}

/** POST /sos — confirmed contacts get a text with the live link. Nafas never calls 999 itself. */
export function sendSos(body: SosRequest): Promise<SosSent> {
  if (useMock()) return mockWith('sos', { device_id: body.device_id, sent_at: new Date().toISOString() });
  return request('POST', '/sos', body);
}

/** POST /events/{id}/feedback — "Was this right?"; a correction becomes a training label. */
export function sendFeedback(eventId: string, body: FeedbackRequest): Promise<Feedback> {
  if (useMock()) return mockWith('feedback', { ...body, event_id: eventId, answered_at: new Date().toISOString() });
  return request('POST', `/events/${id(eventId)}/feedback`, body);
}

/** GET /me/settings */
export function getSettings(): Promise<Settings> {
  return useMock() ? mockSettings() : request('GET', '/me/settings');
}

/** PUT /me/settings — any subset; returns the whole object. */
export function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  return useMock() ? mockSettings(patch) : request('PUT', '/me/settings', patch);
}
