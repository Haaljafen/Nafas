import { act, fireEvent, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import * as api from '@/api';
import { updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import SosScreen, { SOS_HOLD_MS } from '../../app/(tabs)/sos';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useRouter: () => ({ navigate: mockNavigate }), useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(async () => {
  jest.useFakeTimers();
  jest.restoreAllMocks();
  mockNavigate.mockClear();
  await updateSession({ device: { id: 'NF-2048-BH', name: 'Bedroom', mode: 'room' } });
});
afterEach(() => jest.useRealTimers());

describe.each(['en', 'ar'] as const)('SOS (%s)', (lang) => {
  const L = locales[lang];
  const sosButton = () => screen.getByLabelText(L.sos.a11yLabel);

  it('names the confirmed contacts only', async () => {
    await renderIn(lang, <SosScreen />);
    const names = fill(L.list.and, { rest: 'Fatima', last: 'Ali' });
    expect(await screen.findByText(names, { exact: false })).toBeOnTheScreen();
    expect(screen.queryByText(/Noor/)).toBeNull(); // still waiting for confirmation
  });

  it('sends after a 3-second hold, for the user’s device', async () => {
    const spy = jest.spyOn(api, 'sendSos');
    await renderIn(lang, <SosScreen />);
    await screen.findByText(fill(L.list.and, { rest: 'Fatima', last: 'Ali' }), { exact: false });
    await fireEvent(sosButton(), 'pressIn');
    expect(screen.getByText(L.sos.holding)).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTimeAsync(SOS_HOLD_MS));
    expect(spy).toHaveBeenCalledWith({ device_id: 'NF-2048-BH' });
    expect(await screen.findByText(L.sos.sent.split('{{')[0], { exact: false })).toBeOnTheScreen();
  });

  it('does not send if released early', async () => {
    const spy = jest.spyOn(api, 'sendSos');
    await renderIn(lang, <SosScreen />);
    await screen.findByText(fill(L.list.and, { rest: 'Fatima', last: 'Ali' }), { exact: false });
    await fireEvent(sosButton(), 'pressIn');
    await act(() => jest.advanceTimersByTimeAsync(SOS_HOLD_MS - 500));
    await fireEvent(sosButton(), 'pressOut');
    await act(() => jest.advanceTimersByTimeAsync(SOS_HOLD_MS));
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByText(L.sos.hold)).toBeOnTheScreen();
  });

  it('says so when sending fails', async () => {
    jest.spyOn(api, 'sendSos').mockRejectedValue(new Error('offline'));
    await renderIn(lang, <SosScreen />);
    await screen.findByText(fill(L.list.and, { rest: 'Fatima', last: 'Ali' }), { exact: false });
    await fireEvent(sosButton(), 'pressIn');
    await act(() => jest.advanceTimersByTimeAsync(SOS_HOLD_MS));
    expect(await screen.findByText(L.sos.failed)).toBeOnTheScreen();
  });

  it('cannot send with no confirmed contacts', async () => {
    jest.spyOn(api, 'getContacts').mockResolvedValue({ contacts: [] });
    const spy = jest.spyOn(api, 'sendSos');
    await renderIn(lang, <SosScreen />);
    expect(await screen.findByText(L.sos.noContacts)).toBeOnTheScreen();
    await fireEvent(sosButton(), 'pressIn');
    await act(() => jest.advanceTimersByTimeAsync(SOS_HOLD_MS));
    expect(spy).not.toHaveBeenCalled();
  });

  it('calls 999 on one tap, never by itself', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    open.mockClear();
    await renderIn(lang, <SosScreen />);
    await screen.findByText(fill(L.list.and, { rest: 'Fatima', last: 'Ali' }), { exact: false });
    expect(open).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(L.action.call999));
    expect(open).toHaveBeenCalledWith('tel:999');
  });

  it('the contacts card opens Contacts', async () => {
    await renderIn(lang, <SosScreen />);
    await fireEvent.press(await screen.findByText(fill(L.list.and, { rest: 'Fatima', last: 'Ali' }), { exact: false }));
    expect(mockNavigate).toHaveBeenCalledWith('/contacts');
  });
});
