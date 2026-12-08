import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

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
  /** "Monday 7 December": 1 Dec 2026 is a Tuesday. */
  const dec = (d: number) => fill(L.date.dayTitle, { weekday: L.date.weekdayLong[String((d + 1) % 7) as '0'], day: String(d), month: L.date.monthLong['11'] });
  const openPeriod = async (p: keyof typeof L.history.period) => {
    await screen.findByText(L.badge.simulated);
    await fireEvent.press(screen.getByRole('tab', { name: L.history.period[p] }));
  };

  describe('Day', () => {
    it('shows today: title, Leave / Careful counts, time in Stay and a Simulated badge', async () => {
      const spy = jest.spyOn(api, 'getHistorySummary');
      await renderIn(lang, <HistoryScreen />);
      expect(await screen.findByText(`${dec(7)} · Bedroom`)).toBeOnTheScreen();
      expect(spy).toHaveBeenCalledWith('day', '2026-12-07');
      expect(screen.getByLabelText(`1 ${L.decision.Leave}`)).toBeOnTheScreen();
      expect(screen.getByLabelText(`1 ${L.decision.Careful}`)).toBeOnTheScreen();
      expect(screen.getByLabelText(`85% ${L.history.timeInStay}`)).toBeOnTheScreen();
      expect(screen.getByText(L.badge.simulated)).toBeOnTheScreen();
    });

    it('lists the events with the user’s answers', async () => {
      await renderIn(lang, <HistoryScreen />);
      expect(await screen.findByText('20:15')).toBeOnTheScreen();
      expect(screen.getByText(L.history.noAnswerNeeded)).toBeOnTheScreen();
      expect(screen.getByText(`${fill(L.history.youSaid, { answer: L.answer.smoke })} · Bakhoor in the bedroom`)).toBeOnTheScreen();
    });

    it('marks the worst decision of each day in the strip and loads a picked day', async () => {
      const spy = jest.spyOn(api, 'getHistorySummary');
      await renderIn(lang, <HistoryScreen />);
      await screen.findByText('20:15');
      expect(screen.getByLabelText(`${dec(3)}, ${L.decision.Leave}`)).toBeOnTheScreen();
      await fireEvent.press(screen.getByLabelText(`${dec(1)}, ${L.decision.Careful}`));
      await waitFor(() => expect(spy).toHaveBeenLastCalledWith('week'));
      expect(spy).toHaveBeenCalledWith('day', '2026-12-01');
      expect(await screen.findByText('09:40')).toBeOnTheScreen();
    });

    it('tapping an event opens its detail', async () => {
      await renderIn(lang, <HistoryScreen />);
      await fireEvent.press(await screen.findByText('20:15'));
      expect(mockPush).toHaveBeenCalledWith('/event/evt-20261207-2015');
    });

    it('says so when the day can’t load', async () => {
      jest.spyOn(api, 'getHistorySummary').mockRejectedValue(new Error('offline'));
      await renderIn(lang, <HistoryScreen />);
      expect(await screen.findByText(L.history.failed)).toBeOnTheScreen();
    });
  });

  describe('Week', () => {
    it('shows the counts against last week and the statistics (history-summary.json)', async () => {
      await renderIn(lang, <HistoryScreen />);
      await openPeriod('week');
      expect(await screen.findByText(fill(L.date.range, { from: '1', to: fill(L.date.dayMonthYear, { day: '7', month: L.date.monthShort['11'], year: '2026' }) }))).toBeOnTheScreen();
      expect(screen.getByText(`${L.history.current.week} · Bedroom`)).toBeOnTheScreen();
      const leave = screen.getByLabelText(new RegExp(`^${L.history.leaveEvents}: 3\\.`));
      expect(within(leave).getByText('3')).toBeOnTheScreen();
      expect(screen.getByText(fill(L.history.topTrigger, {}))).toBeOnTheScreen();
      expect(screen.getByText(L.pollution.smoke)).toBeOnTheScreen();
      expect(screen.getByText(`${fill(L.history.ofEvents, { count: 4, total: 9 })} · ${fill(L.history.mostly, { source: L.source.bakhoor })}`)).toBeOnTheScreen();
      expect(screen.getByText(L.history.timeOfDay.evening)).toBeOnTheScreen();
      expect(screen.getByText(fill(L.history.share, { decision: L.decision.Stay, percent: 89 }))).toBeOnTheScreen();
      expect(screen.getByText(fill(L.history.share, { decision: L.decision.Leave, percent: 2 }))).toBeOnTheScreen();
      expect(screen.getByText(fill(L.history.alertList, { count: 9 }))).toBeOnTheScreen();
    });

    it('ranks the worst days and opens their event', async () => {
      await renderIn(lang, <HistoryScreen />);
      await openPeriod('week');
      const line = (what: string, time: string) => fill(L.history.whatWhen, { what, time });
      expect(await screen.findByText(line('Bakhoor in the bedroom', '20:15'))).toBeOnTheScreen();
      expect(screen.getByText(`${line(L.pollution.smoke, '20:45')} · ${L.history.notSure}`)).toBeOnTheScreen();
      await fireEvent.press(screen.getByText(line('Bakhoor, family visit', '22:10')));
      expect(mockPush).toHaveBeenCalledWith('/event/evt-20261203-2210');
    });

    it('the arrows move a week back and forward, never past today', async () => {
      const spy = jest.spyOn(api, 'getHistorySummary');
      await renderIn(lang, <HistoryScreen />);
      await openPeriod('week');
      const later = await screen.findByRole('button', { name: L.history.later });
      expect(later).toBeDisabled();
      await fireEvent.press(screen.getByRole('button', { name: L.history.earlier }));
      await waitFor(() => expect(spy).toHaveBeenLastCalledWith('week', '2026-11-30'));
      expect(await screen.findByText(fill(L.date.range, { from: '24', to: fill(L.date.dayMonthYear, { day: '30', month: L.date.monthShort['10'], year: '2026' }) }))).toBeOnTheScreen();
      expect(screen.getByText('Bedroom')).toBeOnTheScreen(); // no "This week"
      await fireEvent.press(screen.getByRole('button', { name: L.history.later }));
      await waitFor(() => expect(spy).toHaveBeenLastCalledWith('week', '2026-12-07'));
    });
  });

  it('Month compares with the 30 days before', async () => {
    await renderIn(lang, <HistoryScreen />);
    await openPeriod('month');
    expect(await screen.findByText(`${L.history.current.month} · Bedroom`)).toBeOnTheScreen();
    expect(screen.getByText(L.history.eventsPerDay)).toBeOnTheScreen();
    expect(screen.getAllByLabelText(new RegExp(`^${L.history.leaveEvents}: \\d+\\. `))).toHaveLength(1);
  });

  it('All shows a rate per week or month and lists Leave events only', async () => {
    const spy = jest.spyOn(api, 'getHistorySummary');
    await renderIn(lang, <HistoryScreen />);
    await openPeriod('all');
    expect(await screen.findByText(L.history.current.all)).toBeOnTheScreen();
    expect(spy).toHaveBeenLastCalledWith('all', undefined);
    expect(screen.getByText(fill(L.date.since, { date: fill(L.date.dayMonthYear, { day: '3', month: L.date.monthShort['2'], year: '2026' }) }))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: L.history.earlier })).toBeNull();
    expect(screen.getByText(L.history.eventsPerMonth)).toBeOnTheScreen();
    expect(screen.getByText(new RegExp(`^${L.history.leaveList.split(' (')[0]} \\(\\d+\\)$`))).toBeOnTheScreen();
  });

  it('the report card opens the doctor report for a matching period', async () => {
    await renderIn(lang, <HistoryScreen />);
    await fireEvent.press(await screen.findByLabelText(`${L.report.cardTitle}. ${L.report.cardSub}`));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/report', params: { period: 'week' } });
    await openPeriod('all');
    await fireEvent.press(await screen.findByLabelText(`${L.report.cardTitle}. ${L.report.cardSub}`));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/report', params: { period: 'quarter' } });
  });

  it('says so when a period can’t load', async () => {
    await renderIn(lang, <HistoryScreen />);
    await screen.findByText(L.badge.simulated);
    jest.spyOn(api, 'getHistorySummary').mockRejectedValue(new Error('offline'));
    await fireEvent.press(screen.getByRole('tab', { name: L.history.period.year }));
    expect(await screen.findByText(L.history.failedPeriod)).toBeOnTheScreen();
  });
});
