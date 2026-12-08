import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import * as api from '@/api';
import { setLanguage } from '@/i18n';
import { getSession, updateSession } from '@/session';
import { locales, renderIn } from '@/test-utils';

import SettingsScreen from '../../app/settings';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn(), canGoBack: () => true }),
  Link: ({ children }: { children: unknown }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/i18n', () => ({ ...jest.requireActual('@/i18n'), setLanguage: jest.fn(() => Promise.resolve()) }));

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.mocked(setLanguage).mockClear();
  mockReplace.mockClear();
  mockPush.mockClear();
  api.resetMockSettings();
  await updateSession({ token: 't', device: { id: 'NF-2048-BH', name: 'Bedroom', mode: 'room' } });
});

describe.each(['en', 'ar'] as const)('Settings (%s)', (lang) => {
  const L = locales[lang];

  it('shows the device from the session and the API', async () => {
    await renderIn(lang, <SettingsScreen />);
    expect(screen.getByText('Bedroom')).toBeOnTheScreen();
    expect(screen.getByText('NF-2048-BH')).toBeOnTheScreen();
    expect(screen.getByText(L.mode.room.label)).toBeOnTheScreen();
    expect(await screen.findByText(L.home.online)).toBeOnTheScreen();
    expect(screen.getByText(L.badge.simulated)).toBeOnTheScreen();
  });

  it('shows the condition and details, and opens Profile details to edit them', async () => {
    await updateSession({ user: { id: 'usr-01', email: 'user@example.com', condition: 'asthma', language: 'en', profile: { severity: 'severe' } } });
    await renderIn(lang, <SettingsScreen />);
    await fireEvent.press(screen.getByLabelText(`${L.settings.profileRow}. ${L.condition.asthma.label} · ${L.details.severity.severe}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/profile-details', params: { from: 'settings' } });
    await updateSession({ user: { id: 'usr-01', email: 'user@example.com', condition: 'asthma', language: 'en', profile: null } });
    expect(await screen.findByText(`${L.condition.asthma.label} · ${L.settings.noDetails}`)).toBeOnTheScreen();
  });

  it('saves a night-mode switch', async () => {
    const spy = jest.spyOn(api, 'updateSettings');
    await renderIn(lang, <SettingsScreen />);
    const morning = screen.getByLabelText(L.settings.morning);
    await waitFor(() => expect(morning).toHaveProp('value', true));
    await fireEvent(morning, 'valueChange', false);
    expect(spy).toHaveBeenCalledWith({ morning_summary: false });
    await waitFor(() => expect(screen.getByLabelText(L.settings.morning)).toHaveProp('value', false));
  });

  it('turns the switch back and says so when saving fails', async () => {
    jest.spyOn(api, 'updateSettings').mockRejectedValue(new Error('offline'));
    await renderIn(lang, <SettingsScreen />);
    const morning = screen.getByLabelText(L.settings.morning);
    await waitFor(() => expect(morning).toHaveProp('value', true));
    await fireEvent(morning, 'valueChange', false);
    expect(await screen.findByText(L.settings.saveFailed)).toBeOnTheScreen();
    expect(screen.getByLabelText(L.settings.morning)).toHaveProp('value', true);
  });

  it('switches language', async () => {
    await renderIn(lang, <SettingsScreen />);
    const other = lang === 'en' ? 'العربية' : 'English';
    await fireEvent.press(screen.getByText(other));
    expect(setLanguage).toHaveBeenCalledWith(lang === 'en' ? 'ar' : 'en');
  });

  it('signs out after confirming', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderIn(lang, <SettingsScreen />);
    await fireEvent.press(screen.getByText(L.settings.signOut));
    expect(getSession().token).toBe('t'); // nothing happens before confirming
    const buttons = alert.mock.calls[0][2]!;
    await act(async () => {
      await buttons.find((b) => b.style === 'destructive')!.onPress!();
    });
    expect(getSession()).toMatchObject({ token: null, device: null });
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/sign-in', params: { mode: 'signin' } }));
  });
});
