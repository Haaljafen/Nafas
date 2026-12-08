import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import EventScreen from '../../app/event/[id]';

let mockId = 'evt-20261207-2015';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: mockId }),
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(async () => {
  await updateSession({ user: { id: 'usr-01', email: 'user@example.com', condition: 'asthma', language: 'en', profile: { has_reliever: true } } });
  jest.restoreAllMocks();
  mockId = 'evt-20261207-2015';
});

describe.each(['en', 'ar'] as const)('Event detail (%s)', (lang) => {
  const L = locales[lang];

  it('shows the decision, why, readings and the user’s answer', async () => {
    await renderIn(lang, <EventScreen />);
    expect(await screen.findByText(L.decision.Leave)).toBeOnTheScreen();
    expect(screen.getByText(`${L.pollution.smoke} · ${L.source.bakhoor}`)).toBeOnTheScreen();
    expect(screen.getByText(L.reason.pm_rising)).toBeOnTheScreen();
    expect(screen.getByText(L.advice.leave_room_inhaler)).toBeOnTheScreen();
    expect(screen.getByLabelText(`PM2.5, 96 µg/m³, ${L.reading.level.high}`)).toBeOnTheScreen();
    expect(screen.getByLabelText(`PM10, 110 µg/m³`)).toBeOnTheScreen(); // no level from the API
    expect(screen.getByText('87')).toBeOnTheScreen();
    expect(screen.getByText(`${L.answer.smoke} · ${fill(L.event.quoted, { note: 'Bakhoor in the bedroom' })}`)).toBeOnTheScreen();
    expect(screen.getByText(L.badge.simulated)).toBeOnTheScreen();
  });

  it('"Yes" confirms the event', async () => {
    const spy = jest.spyOn(api, 'sendFeedback');
    await renderIn(lang, <EventScreen />);
    await fireEvent.press(await screen.findByText(L.event.yes));
    expect(await screen.findByText(L.event.thanksYes)).toBeOnTheScreen();
    expect(spy).toHaveBeenCalledWith('evt-20261207-2015', { correct: true, label: null });
  });

  it('"No, correct it" sends the corrected label', async () => {
    const spy = jest.spyOn(api, 'sendFeedback');
    await renderIn(lang, <EventScreen />);
    await fireEvent.press(await screen.findByText(L.event.correctIt));
    await fireEvent.press(screen.getByText(L.event.sendCorrection)); // nothing picked yet
    expect(spy).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(L.answer.dust));
    await fireEvent.press(screen.getByText(L.event.sendCorrection));
    expect(await screen.findByText(fill(L.event.thanksCorrected, { label: L.answer.dust }))).toBeOnTheScreen();
    expect(spy).toHaveBeenCalledWith('evt-20261207-2015', { correct: false, label: 'dust' });
  });

  it('keeps the buttons and says so when sending fails', async () => {
    jest.spyOn(api, 'sendFeedback').mockRejectedValue(new Error('offline'));
    await renderIn(lang, <EventScreen />);
    await fireEvent.press(await screen.findByText(L.event.yes));
    expect(await screen.findByText(L.event.feedbackFailed)).toBeOnTheScreen();
    expect(screen.getByText(L.event.yes)).toBeOnTheScreen();
  });

  it('a Stay event has no answer card', async () => {
    mockId = 'evt-20261207-0810';
    await renderIn(lang, <EventScreen />);
    expect(await screen.findByText(L.decision.Stay)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText(L.event.yourAnswer)).toBeNull());
  });
});
