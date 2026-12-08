import { act, render, screen } from '@testing-library/react-native';
import fs from 'fs';
import i18next from 'i18next';
import path from 'path';
import { I18nextProvider, initReactI18next } from 'react-i18next';

import { resetAlerts } from '@/alerts';
import type { DeviceState } from '@/api';
import { useDeviceState } from '@/hooks/useDeviceState';
import { updateSession } from '@/session';

import HomeScreen from '../../app/(tabs)/index';
import ar from '../../locales/ar.json';
import en from '../../locales/en.json';

jest.mock('@/hooks/useDeviceState', () => ({ useDeviceState: jest.fn() }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  useRouter: () => ({ push: mockPush }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const EXAMPLES = path.resolve(__dirname, '../../../contract/api-examples');
// Frozen clock, so "Updated 10 s ago" doesn't depend on how fast the test runs.
const NOW = Date.parse('2026-12-07T20:15:20+03:00');
const example = (file: string): DeviceState => ({
  ...JSON.parse(fs.readFileSync(path.join(EXAMPLES, file), 'utf8')),
  updated_at: new Date(NOW - 10_000).toISOString(),
});
// A user with a reliever inhaler: the advice mentions it (profile details are optional).
const USER = { id: 'usr-01', email: 'user@example.com', condition: 'asthma', language: 'en', profile: { has_reliever: true } } as const;
beforeEach(async () => {
  await updateSession({ user: { ...USER, profile: { ...USER.profile } } });
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  mockPush.mockClear();
  resetAlerts();
});
afterEach(() => jest.restoreAllMocks());

const i18n = i18next.createInstance();
beforeAll(() =>
  i18n.use(initReactI18next).init({
    lng: 'en',
    resources: { en: { translation: en }, ar: { translation: ar } },
    interpolation: { escapeValue: false },
  }),
);

async function renderHome(state: DeviceState | null, lang: 'en' | 'ar', error: Error | null = null) {
  // Mounted trees re-render on a language change, so it goes through act.
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  jest.mocked(useDeviceState).mockReturnValue({ state, error });
  return render(
    <I18nextProvider i18n={i18n}>
      <HomeScreen />
    </I18nextProvider>,
  );
}

describe.each(['en', 'ar'] as const)('Home (%s)', (lang) => {
  const L = lang === 'en' ? en : ar;

  it.each([
    ['device-state-stay.json', 'Stay', 'air_clean', 'none_needed'],
    ['device-state-careful.json', 'Careful', 'co2_high', 'ventilate'],
    ['device-state.json', 'Leave', 'pm_rising', 'leave_room_inhaler'],
  ] as const)('%s shows the decision, translated reason and advice, and the chips', async (file, decision, reason, advice) => {
    const state = example(file);
    await renderHome(state, lang);
    expect(screen.getByText(L.decision[decision])).toBeOnTheScreen();
    expect(screen.getByText(L.reason[reason])).toBeOnTheScreen();
    expect(screen.getByText(L.advice[advice])).toBeOnTheScreen();
    expect(screen.getByText(L.badge.simulated)).toBeOnTheScreen();
    expect(screen.getByText(L.home.ask)).toBeOnTheScreen();
    expect(screen.getByText(state.device.name)).toBeOnTheScreen();
    expect(screen.getByText(`${L.home.online} · ${L.time.updatedSeconds.replace('{{count}}', '10')}`)).toBeOnTheScreen();
  });

  it('without a reliever inhaler the advice doesn’t mention one', async () => {
    await updateSession({ user: { ...USER, profile: null } });
    await renderHome(example('device-state.json'), lang);
    expect(screen.getByText(L.adviceNoInhaler.leave_room_inhaler)).toBeOnTheScreen();
    expect(screen.queryByText(L.advice.leave_room_inhaler)).toBeNull();
  });

  it('a matching trigger shows the sensitive note; Stay never does', async () => {
    await updateSession({ user: { ...USER, profile: { triggers: ['cold_air', 'smoke'] } } });
    await renderHome(example('device-state.json'), lang);
    expect(screen.getByText(L.home.sensitiveTrigger.replace('{{trigger}}', L.details.trigger.smoke))).toBeOnTheScreen();
    await renderHome(example('device-state-stay.json'), lang);
    expect(screen.queryByText(L.home.sensitiveTrigger.replace('{{trigger}}', L.details.trigger.smoke))).toBeNull();
  });

  it('a severe profile shows the sensitive note when the air is not clean', async () => {
    await updateSession({ user: { ...USER, profile: { severity: 'severe', triggers: ['dust'] } } });
    await renderHome(example('device-state-careful.json'), lang); // stuffy: no trigger matches
    expect(screen.getByText(L.home.sensitiveSevere)).toBeOnTheScreen();
  });

  it('no details, no sensitive note', async () => {
    await updateSession({ user: { ...USER, profile: null } });
    await renderHome(example('device-state.json'), lang);
    expect(screen.queryByText(L.home.sensitiveSevere)).toBeNull();
  });

  it('shows likely_source after the type only when it is set', async () => {
    await renderHome(example('device-state.json'), lang);
    expect(screen.getByText(`${L.pollution.smoke} · ${L.source.bakhoor}`)).toBeOnTheScreen();

    await renderHome(example('device-state-stay.json'), lang);
    expect(screen.getByText(L.pollution.clean)).toBeOnTheScreen();
    expect(screen.queryByText(`${L.pollution.clean} · `, { exact: false })).toBeNull();
  });

  it('hides the Simulated badge for real devices', async () => {
    await renderHome({ ...example('device-state-stay.json'), simulated: false }, lang);
    expect(screen.queryByText(L.badge.simulated)).toBeNull();
  });

  it('shows a waiting message when the first load fails', async () => {
    await renderHome(null, lang, new Error('offline'));
    expect(screen.getByText(L.home.cannotConnect)).toBeOnTheScreen();
  });

  it('opens the serious alert once per Leave event, never for Stay or Careful', async () => {
    await renderHome(example('device-state-stay.json'), lang);
    await renderHome(example('device-state-careful.json'), lang);
    expect(mockPush).not.toHaveBeenCalled();
    await renderHome(example('device-state.json'), lang);
    expect(mockPush).toHaveBeenCalledWith('/alert');
    await renderHome(example('device-state.json'), lang);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('keeps the last state and warns when an update fails', async () => {
    await renderHome(example('device-state-careful.json'), lang, new Error('offline'));
    expect(screen.getByText(L.decision.Careful)).toBeOnTheScreen();
    expect(screen.getByText(L.home.cannotUpdate)).toBeOnTheScreen();
  });
});
