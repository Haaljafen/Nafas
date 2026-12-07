import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { clearSession, getSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import AddDeviceScreen from '../../app/add-device';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: mockReplace }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(async () => {
  jest.restoreAllMocks();
  mockReplace.mockClear();
  await clearSession();
});

describe.each(['en', 'ar'] as const)('Add device (%s)', (lang) => {
  const L = locales[lang];

  it('shows QR, device ID, mode and name with quick picks, step 3 of 3', async () => {
    await renderIn(lang, <AddDeviceScreen />);
    expect(screen.getByText(fill(L.onboarding.step, { step: 3, total: 3 }))).toBeOnTheScreen();
    expect(screen.getByText(L.device.scanTitle)).toBeOnTheScreen();
    expect(screen.getByText(L.mode.room.label)).toBeOnTheScreen();
    expect(screen.getByText(L.mode.on_the_go.label)).toBeOnTheScreen();
    for (const p of ['bedroom', 'livingRoom', 'majlis', 'car'] as const) expect(screen.getByText(L.device.places[p])).toBeOnTheScreen();
  });

  it('QR is a placeholder that points to the ID field', async () => {
    await renderIn(lang, <AddDeviceScreen />);
    await fireEvent.press(screen.getByText(L.device.scanTitle));
    expect(screen.getByText(L.device.scanSoon)).toBeOnTheScreen();
  });

  it('connects with ID, mode and a quick-pick name, saves the device and opens Home', async () => {
    const spy = jest.spyOn(api, 'addDevice');
    await renderIn(lang, <AddDeviceScreen />);
    await fireEvent.changeText(screen.getByLabelText(L.device.id), 'NF-2048-BH');
    await fireEvent.press(screen.getByText(L.mode.on_the_go.label));
    await fireEvent.press(screen.getByText(L.device.places.majlis));
    await fireEvent.press(screen.getByText(L.device.connect));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
    expect(spy).toHaveBeenCalledWith({ device_id: 'NF-2048-BH', name: L.device.places.majlis, mode: 'on_the_go' });
    expect(getSession().device).toEqual({ id: 'NF-2048-BH', name: L.device.places.majlis, mode: 'on_the_go' });
  });

  it('needs an ID and a name', async () => {
    const spy = jest.spyOn(api, 'addDevice');
    await renderIn(lang, <AddDeviceScreen />);
    await fireEvent.press(screen.getByText(L.device.places.car));
    await fireEvent.press(screen.getByText(L.device.connect));
    expect(spy).not.toHaveBeenCalled();
  });
});
