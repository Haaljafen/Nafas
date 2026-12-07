import AsyncStorage from '@react-native-async-storage/async-storage';

import { clearSession, getSession, isOnboarded, loadSession, updateSession } from '@/session';

const user = { id: 'u-1', email: 'a@example.com', language: 'en' as const };
const device = { id: 'NF-2048-BH', name: 'Bedroom', mode: 'room' as const };

beforeEach(() => clearSession());

describe('isOnboarded (which screen the app opens on)', () => {
  it.each([
    ['nothing yet → Welcome', {}, false],
    ['signed in only → Welcome', { token: 't', user: { ...user, condition: null } }, false],
    ['profile done, no device → Welcome', { token: 't', user: { ...user, condition: 'asthma' as const } }, false],
    ['everything → Home', { token: 't', user: { ...user, condition: 'none' as const }, device }, true],
  ])('%s', async (_, patch, expected) => {
    await updateSession(patch);
    expect(isOnboarded(getSession())).toBe(expected);
  });
});

it('the session survives a restart and sign out clears it', async () => {
  await updateSession({ token: 't', user: { ...user, condition: 'asthma' }, device });
  await loadSession();
  expect(isOnboarded(getSession())).toBe(true);
  await clearSession();
  expect(await AsyncStorage.getItem('nafas.session')).toBeNull();
  expect(isOnboarded(getSession())).toBe(false);
});
