import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import fs from 'fs';
import path from 'path';
import { Linking } from 'react-native';

import { ALERT_COUNTDOWN_S } from '@/alerts';
import * as api from '@/api';
import type { DeviceState } from '@/api';
import { useDeviceState } from '@/hooks/useDeviceState';
import { updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import SeriousAlertScreen from '../../app/alert';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/hooks/useDeviceState', () => ({ useDeviceState: jest.fn() }));

const leave: DeviceState = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../../../contract/api-examples/device-state.json'), 'utf8'),
);

beforeEach(async () => {
  await updateSession({ user: { id: 'usr-01', email: 'user@example.com', condition: 'asthma', language: 'en', profile: { has_reliever: true } } });
  jest.restoreAllMocks();
  jest.useFakeTimers();
  mockBack.mockClear();
  jest.mocked(useDeviceState).mockReturnValue({ state: leave, error: null });
});
afterEach(() => jest.useRealTimers());

describe.each(['en', 'ar'] as const)('Serious alert (%s)', (lang) => {
  const L = locales[lang];

  it('says Leave now, why, where and what to do, with the Simulated badge', async () => {
    await renderIn(lang, <SeriousAlertScreen />);
    expect(screen.getByText(L.alert.title)).toBeOnTheScreen();
    expect(screen.getByText(L.alert.detected.smoke)).toBeOnTheScreen();
    expect(screen.getByText(`20:15 · ${leave.device.name}`)).toBeOnTheScreen();
    const reason = L.reason.pm_rising.replace(/\.$/, '');
    expect(screen.getByText(fill(L.alert.body, { reason, place: leave.device.name, advice: L.advice.leave_room_inhaler }))).toBeOnTheScreen();
    expect(screen.getByText('PM2.5 96 µg/m³ ↑')).toBeOnTheScreen();
    expect(screen.getByText(L.badge.simulated)).toBeOnTheScreen();
  });

  it('counts down to telling contacts, then says they were told', async () => {
    await renderIn(lang, <SeriousAlertScreen />);
    expect(screen.getByText(fill(L.alert.countdown, { time: '2:00' }))).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTimeAsync(15_000));
    expect(screen.getByText(fill(L.alert.countdown, { time: '1:45' }))).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTimeAsync(ALERT_COUNTDOWN_S * 1000));
    expect(screen.getByText(L.alert.contactsTold)).toBeOnTheScreen();
  });

  it('"I\'m OK" acknowledges the event and closes', async () => {
    const spy = jest.spyOn(api, 'acknowledgeAlert');
    await renderIn(lang, <SeriousAlertScreen />);
    await fireEvent.press(screen.getByText(L.action.imOk));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledWith('evt-20261207-2015');
  });

  it('never dials by itself: 999 only opens on tap', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    open.mockClear();
    await renderIn(lang, <SeriousAlertScreen />);
    await act(() => jest.advanceTimersByTimeAsync((ALERT_COUNTDOWN_S + 5) * 1000));
    expect(open).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(L.action.call999));
    expect(open).toHaveBeenCalledWith('tel:999');
  });
});
