import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { setLanguage } from '@/i18n';
import { locales, renderIn } from '@/test-utils';

import WelcomeScreen from '../../app/welcome';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/i18n', () => ({ LANGUAGES: ['en', 'ar'], setLanguage: jest.fn(() => Promise.resolve()) }));

beforeEach(() => jest.clearAllMocks());

describe.each(['en', 'ar'] as const)('Welcome (%s)', (lang) => {
  const L = locales[lang];

  it('shows the pitch, the three decisions and both languages', async () => {
    await renderIn(lang, <WelcomeScreen />);
    expect(screen.getByText(L.welcome.title)).toBeOnTheScreen();
    for (const d of ['Stay', 'Careful', 'Leave'] as const) expect(screen.getByText(L.decision[d])).toBeOnTheScreen();
    expect(screen.getByText('English')).toBeOnTheScreen();
    expect(screen.getByText('العربية')).toBeOnTheScreen();
  });

  it('picking a language saves it and goes on to Sign in', async () => {
    await renderIn(lang, <WelcomeScreen />);
    await fireEvent.press(screen.getByText('العربية'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/sign-in'));
    expect(setLanguage).toHaveBeenCalledWith('ar');
  });

  it('"Sign in" opens the sign-in tab', async () => {
    await renderIn(lang, <WelcomeScreen />);
    await fireEvent.press(screen.getByText(L.welcome.signIn));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/sign-in', params: { mode: 'signin' } });
  });
});
