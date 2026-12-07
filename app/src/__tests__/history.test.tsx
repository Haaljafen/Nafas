import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import HistoryScreen from '../../app/(tabs)/history';

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useRouter: () => ({ push: mockPush }), useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-07T21:00:00+03:00'), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.restoreAllMocks();
  mockPush.mockClear();
  await updateSession({ device: { id: 'NF-2048-BH', name: 'Bedroom', mode: 'room' } });
});
afterEach(() => jest.useRealTimers());

describe.each(['en', 'ar'] as const)('History (%s)', (lang) => {
  const L = locales[lang];

  it('shows today for the user’s device, with the day summary and a Simulated badge', async () => {
    const spy = jest.spyOn(api, 'getHistory');
    await renderIn(lang, <HistoryScreen />);
    const title = fill(L.date.dayTitle, { weekday: L.date.weekdayLong['1'], day: '7', month: L.date.monthLong['11'] });
    expect(await screen.findByText(`${title} · Bedroom`)).toBeOnTheScreen();
    expect(spy).toHaveBeenCalledWith('NF-2048-BH', '2026-12-07');
    expect(screen.getByText(L.history.mostOfDay)).toBeOnTheScreen();
    expect(screen.getAllByText(fill(L.history.count, { count: '1' }))).toHaveLength(2);
    expect(screen.getByText(L.badge.simulated)).toBeOnTheScreen();
  });

  it('lists the events with the user’s answers', async () => {
    await renderIn(lang, <HistoryScreen />);
    expect(await screen.findByText('20:15')).toBeOnTheScreen();
    expect(screen.getByText(L.history.noAnswerNeeded)).toBeOnTheScreen();
    expect(screen.getByText(`${fill(L.history.youSaid, { answer: L.answer.smoke })} · Bakhoor in the bedroom`)).toBeOnTheScreen();
  });

  it('a day in the strip loads that day', async () => {
    const spy = jest.spyOn(api, 'getHistory');
    await renderIn(lang, <HistoryScreen />);
    await screen.findByText('20:15');
    await fireEvent.press(screen.getByLabelText(fill(L.date.dayTitle, { weekday: L.date.weekdayLong['2'], day: '1', month: L.date.monthLong['11'] })));
    await waitFor(() => expect(spy).toHaveBeenLastCalledWith('NF-2048-BH', '2026-12-01'));
  });

  it('tapping an event opens its detail', async () => {
    await renderIn(lang, <HistoryScreen />);
    await fireEvent.press(await screen.findByText('20:15'));
    expect(mockPush).toHaveBeenCalledWith('/event/evt-20261207-2015');
  });

  it('says so when the day can’t load', async () => {
    jest.spyOn(api, 'getHistory').mockRejectedValue(new Error('offline'));
    await renderIn(lang, <HistoryScreen />);
    expect(await screen.findByText(L.history.failed)).toBeOnTheScreen();
  });
});
