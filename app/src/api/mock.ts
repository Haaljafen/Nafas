/**
 * Mock data = the contract examples, so the app and the API share one source of truth.
 * JSON imports widen "Leave" to string, hence the casts; src/api/__tests__ checks the values.
 */
import authLogin from '@contract/api-examples/auth-login.json';
import contacts from '@contract/api-examples/contacts.json';
import deviceState from '@contract/api-examples/device-state.json';
import event from '@contract/api-examples/event.json';
import history from '@contract/api-examples/history.json';

import type { AuthSession, ContactList, DeviceState, EventDetail, History } from './types';

export const mockData = {
  deviceState: deviceState as DeviceState,
  history: history as History,
  event: event as EventDetail,
  contacts: contacts as ContactList,
  authLogin: authLogin as AuthSession,
};

/** Fresh copy each call, so a screen can never mutate the shared example. */
export function mock<K extends keyof typeof mockData>(key: K): Promise<(typeof mockData)[K]> {
  return Promise.resolve(JSON.parse(JSON.stringify(mockData[key])));
}
