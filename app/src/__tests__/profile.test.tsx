import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { getSession, updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import ProfileScreen from '../../app/profile';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true, replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(async () => {
  jest.restoreAllMocks();
  mockPush.mockClear();
  await updateSession({ token: 't', user: { id: 'usr-01', email: 'a@example.com', condition: null, language: 'en' } });
});

describe.each(['en', 'ar'] as const)('Profile (%s)', (lang) => {
  const L = locales[lang];

  it('lists the five conditions, step 2 of 3, and the early-warning note', async () => {
    await renderIn(lang, <ProfileScreen />);
    expect(screen.getByText(fill(L.onboarding.step, { step: 2, total: 3 }))).toBeOnTheScreen();
    for (const c of ['asthma', 'allergy', 'copd', 'child', 'none'] as const) {
      expect(screen.getByText(L.condition[c].label)).toBeOnTheScreen();
    }
    expect(screen.getByText(L.profile.noteStrong)).toBeOnTheScreen();
  });

  it('saves the chosen condition and goes to the optional details', async () => {
    const spy = jest.spyOn(api, 'updateProfile');
    await renderIn(lang, <ProfileScreen />);
    await fireEvent.press(screen.getByText(L.action.continue)); // nothing chosen yet
    expect(spy).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(L.condition.copd.label));
    await fireEvent.press(screen.getByText(L.action.continue));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/profile-details'));
    expect(spy).toHaveBeenCalledWith({ condition: 'copd' });
    expect(getSession().user?.condition).toBe('copd');
  });
});
