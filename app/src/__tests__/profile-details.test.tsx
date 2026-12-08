import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { getSession, updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import ProfileDetailsScreen, { cleanProfile } from '../../app/profile-details';

const mockPush = jest.fn();
let mockFrom: string | undefined;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
  useLocalSearchParams: () => ({ from: mockFrom }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const USER = { id: 'usr-01', email: 'user@example.com', condition: 'asthma' as const, language: 'en' as const };

beforeEach(async () => {
  jest.restoreAllMocks();
  mockPush.mockClear();
  mockFrom = undefined;
  await updateSession({ token: 't', user: { ...USER, profile: null } });
});

it('cleanProfile drops empty fields', () => {
  expect(cleanProfile({ triggers: [], notes: '  ' })).toBeNull();
  expect(cleanProfile({ has_reliever: false, notes: ' at night ' })).toEqual({ has_reliever: false, notes: 'at night' });
});

describe.each(['en', 'ar'] as const)('Profile details (%s)', (lang) => {
  const L = locales[lang];

  describe('in onboarding', () => {
    it('is optional: step 2 of 3, Skip goes to Add device without saving', async () => {
      const spy = jest.spyOn(api, 'updateProfile');
      await renderIn(lang, <ProfileDetailsScreen />);
      expect(screen.getByText(fill(L.onboarding.step, { step: 2, total: 3 }))).toBeOnTheScreen();
      expect(screen.getByText(L.details.noMedicine)).toBeOnTheScreen();
      await fireEvent.press(screen.getByText(L.details.skip));
      expect(mockPush).toHaveBeenCalledWith('/add-device');
      expect(spy).not.toHaveBeenCalled();
    });

    it('Continue with nothing picked is the same as Skip', async () => {
      const spy = jest.spyOn(api, 'updateProfile');
      await renderIn(lang, <ProfileDetailsScreen />);
      await fireEvent.press(screen.getByText(L.action.continue));
      expect(mockPush).toHaveBeenCalledWith('/add-device');
      expect(spy).not.toHaveBeenCalled();
    });

    it('saves what was picked, then goes to Add device', async () => {
      const spy = jest.spyOn(api, 'updateProfile');
      await renderIn(lang, <ProfileDetailsScreen />);
      await fireEvent.press(screen.getByRole('radio', { name: L.details.for.child }));
      await fireEvent.press(screen.getByRole('radio', { name: L.details.severity.severe }));
      await fireEvent.press(screen.getByRole('checkbox', { name: L.details.trigger.dust }));
      await fireEvent.press(screen.getByRole('checkbox', { name: L.details.trigger.perfume }));
      await fireEvent.press(screen.getByRole('checkbox', { name: L.details.trigger.dust })); // unpick
      await fireEvent.press(screen.getByRole('radio', { name: L.details.yes }));
      await fireEvent.changeText(screen.getByLabelText(L.details.notesLabel), ' worse at night ');
      await fireEvent.press(screen.getByText(L.action.continue));
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/add-device'));
      const profile = { for: 'child', severity: 'severe', triggers: ['perfume'], has_reliever: true, notes: 'worse at night' };
      expect(spy).toHaveBeenCalledWith({ profile });
      expect(getSession().user?.profile).toEqual(profile);
      expect(getSession().user?.condition).toBe('asthma');
    });

    it('says so when saving fails and stays', async () => {
      jest.spyOn(api, 'updateProfile').mockRejectedValue(new Error('offline'));
      await renderIn(lang, <ProfileDetailsScreen />);
      await fireEvent.press(screen.getByRole('radio', { name: L.details.no }));
      await fireEvent.press(screen.getByText(L.action.continue));
      expect(await screen.findByText(L.details.failed)).toBeOnTheScreen();
      expect(mockPush).not.toHaveBeenCalled();
    });
  });

  describe('from Settings', () => {
    beforeEach(async () => {
      mockFrom = 'settings';
      await updateSession({ user: { ...USER, profile: { severity: 'mild', has_reliever: true } } });
    });

    it('shows the saved details and saves a change', async () => {
      const spy = jest.spyOn(api, 'updateProfile');
      await renderIn(lang, <ProfileDetailsScreen />);
      expect(screen.getByRole('radio', { name: L.details.severity.mild })).toBeChecked();
      expect(screen.queryByText(L.details.skip)).toBeNull();
      await fireEvent.press(screen.getByRole('radio', { name: L.details.severity.moderate }));
      await fireEvent.press(screen.getByText(L.details.save));
      expect(await screen.findByText(L.details.saved)).toBeOnTheScreen();
      expect(spy).toHaveBeenCalledWith({ profile: { severity: 'moderate', has_reliever: true } });
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('clears every detail', async () => {
      const spy = jest.spyOn(api, 'updateProfile');
      await renderIn(lang, <ProfileDetailsScreen />);
      await fireEvent.press(screen.getByText(L.details.clear));
      expect(await screen.findByText(L.details.cleared)).toBeOnTheScreen();
      expect(spy).toHaveBeenCalledWith({ profile: null });
      expect(getSession().user?.profile).toBeNull();
      expect(screen.getByRole('radio', { name: L.details.severity.mild })).not.toBeChecked();
    });
  });
});
