import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '@/api';
import { updateSession } from '@/session';
import { locales, renderIn } from '@/test-utils';

import AskSheet, { SAVED_CLOSE_MS } from '../../app/ask';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(async () => {
  jest.restoreAllMocks();
  mockBack.mockClear();
  await updateSession({ device: { id: 'NF-2048-BH', name: 'Bedroom', mode: 'room' } });
});

describe.each(['en', 'ar'] as const)('"What do you see or smell?" (%s)', (lang) => {
  const L = locales[lang];

  it('offers the six answers', async () => {
    await renderIn(lang, <AskSheet />);
    expect(screen.getByText(L.home.ask)).toBeOnTheScreen();
    for (const a of ['dust', 'smoke', 'smell', 'stuffy', 'clean', 'unsure'] as const) expect(screen.getByText(L.answer[a])).toBeOnTheScreen();
  });

  it.each([
    ['stuffy', 'stuffy'],
    ['clean', 'clean'], // "Nothing" is saved as clean
    ['unsure', 'unsure'],
  ] as const)('sends "%s" for the user\'s device and closes', async (option, label) => {
    const spy = jest.spyOn(api, 'sendAnswer');
    await renderIn(lang, <AskSheet />);
    await fireEvent.press(screen.getByText(L.ask.send)); // nothing picked yet
    expect(spy).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText(L.answer[option]));
    await fireEvent.press(screen.getByText(L.ask.send));
    expect(await screen.findByText(L.ask.saved)).toBeOnTheScreen(); // the user sees it was saved
    expect(mockBack).not.toHaveBeenCalled();
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1), { timeout: SAVED_CLOSE_MS + 1000 });
    expect(spy).toHaveBeenCalledWith('NF-2048-BH', { label, note: null });
  });

  it('keeps the sheet open and says so when sending fails', async () => {
    jest.spyOn(api, 'sendAnswer').mockRejectedValue(new Error('offline'));
    await renderIn(lang, <AskSheet />);
    await fireEvent.press(screen.getByText(L.answer.dust));
    await fireEvent.press(screen.getByText(L.ask.send));
    expect(await screen.findByText(L.ask.failed)).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });
});
