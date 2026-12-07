import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { getSession, updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import SignInScreen from '../../app/sign-in';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockClear();
  mockParams = {};
});

describe.each(['en', 'ar'] as const)('Sign in (%s)', (lang) => {
  const L = locales[lang];

  it('starts on Create account, step 1 of 3', async () => {
    await renderIn(lang, <SignInScreen />);
    expect(screen.getByText(L.auth.createTitle)).toBeOnTheScreen();
    expect(screen.getByText(fill(L.onboarding.step, { step: 1, total: 3 }))).toBeOnTheScreen();
    expect(screen.getByText(fill(L.auth.passwordRule, { count: 8 }))).toBeOnTheScreen();
  });

  it('opens on the Sign in tab from Welcome', async () => {
    mockParams = { mode: 'signin' };
    await renderIn(lang, <SignInScreen />);
    expect(screen.getByText(L.auth.signInTitle)).toBeOnTheScreen();
  });

  it('keeps the button disabled until email and an 8-character password are entered', async () => {
    const spy = jest.spyOn(api, 'register');
    await renderIn(lang, <SignInScreen />);
    await fireEvent.changeText(screen.getByLabelText(L.auth.email), 'hajar@example.com');
    await fireEvent.changeText(screen.getByLabelText(L.auth.password), 'short');
    await fireEvent.press(screen.getByRole('button', { name: L.auth.tabCreate }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('creates the account, saves the session and goes to Profile', async () => {
    await updateSession({ device: { id: 'NF-OLD', name: 'Old', mode: 'room' } }); // from an earlier account on this phone
    await renderIn(lang, <SignInScreen />);
    await fireEvent.changeText(screen.getByLabelText(L.auth.email), 'hajar@example.com');
    await fireEvent.changeText(screen.getByLabelText(L.auth.password), 'nafas-demo-2026');
    await fireEvent.press(screen.getByRole('button', { name: L.auth.tabCreate }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/profile'));
    expect(getSession().token).toBe('mock-token-not-a-real-secret');
    expect(getSession().device).toBeNull(); // Add device comes again after Profile
  });

  it('shows an error when sign-in fails', async () => {
    jest.spyOn(api, 'login').mockRejectedValue(new Error('401'));
    mockParams = { mode: 'signin' };
    await renderIn(lang, <SignInScreen />);
    await fireEvent.changeText(screen.getByLabelText(L.auth.email), 'hajar@example.com');
    await fireEvent.changeText(screen.getByLabelText(L.auth.password), 'nafas-demo-2026');
    await fireEvent.press(screen.getByRole('button', { name: L.auth.tabSignIn }));
    expect(await screen.findByText(L.auth.signInFailed)).toBeOnTheScreen();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
