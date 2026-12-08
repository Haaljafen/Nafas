import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import * as api from '@/api';
import { reportHtml } from '@/report/html';
import { updateSession } from '@/session';
import { fill, locales, renderIn } from '@/test-utils';

import ReportScreen from '../../app/report';

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ period: 'week' }), useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-webview', () => {
  const { View } = jest.requireActual('react-native');
  return { WebView: (props: { source: { html: string } }) => <View testID="report-preview" {...{ html: props.source.html }} /> };
});
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(async () => ({ uri: 'file:///tmp/report.pdf', numberOfPages: 1 })) }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));

const user = { id: 'usr-01', email: 'user@example.com', condition: 'asthma' as const, language: 'en' as const, profile: { severity: 'severe' as const, triggers: ['dust' as const], has_reliever: true, notes: '<b>night</b> cough' } };

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-07T21:00:00+03:00'), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.clearAllMocks();
  await updateSession({ user, device: { id: 'NF-2048-BH', name: 'Bedroom', mode: 'room' } });
});
afterEach(() => jest.useRealTimers());

const previewHtml = (): string => screen.getByTestId('report-preview').props.html;

/** Renders the screen and lays out the preview box (tests have no real layout). */
async function open(lang: 'en' | 'ar') {
  await renderIn(lang, <ReportScreen />);
  await fireEvent(screen.getByLabelText(locales[lang].report.previewA11y), 'layout', { nativeEvent: { layout: { width: 350, height: 495 } } });
  await waitFor(() => expect(screen.getByTestId('report-preview')).toBeOnTheScreen());
}

describe.each(['en', 'ar'] as const)('Report for your doctor (%s)', (lang) => {
  const L = locales[lang];

  it('previews the period from History in the app language, and sends nothing by itself', async () => {
    const spy = jest.spyOn(api, 'getHistorySummary');
    await open(lang);
    expect(spy).toHaveBeenCalledWith('week');
    const html = previewHtml();
    expect(html).toContain(`dir="${lang === 'ar' ? 'rtl' : 'ltr'}"`);
    expect(html).toContain(L.report.doc.footer);
    expect(html).toContain(L.report.doc.simulated);
    expect(screen.getByText(fill(L.report.includes, { count: 3 }))).toBeOnTheScreen();
    expect(Print.printToFileAsync).not.toHaveBeenCalled();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  it('switches the report language without changing the app', async () => {
    await open(lang);
    const other = lang === 'en' ? 'ar' : 'en';
    await fireEvent.press(screen.getByText(other === 'ar' ? 'العربية' : 'English'));
    await waitFor(() => expect(previewHtml()).toContain(locales[other].report.doc.footer));
    expect(screen.getByText(L.report.title)).toBeOnTheScreen();
  });

  it('Share makes the PDF and opens the share sheet', async () => {
    await open(lang);
    await fireEvent.press(screen.getByText(L.report.share));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/report.pdf', expect.objectContaining({ mimeType: 'application/pdf' })));
    const printed = (jest.mocked(Print.printToFileAsync).mock.calls[0][0] as { html: string }).html;
    expect(printed).toContain(L.report.doc.footer);
    expect(printed).not.toContain('zoom'); // the PDF is full size; only the preview is shrunk
    expect(previewHtml()).toContain('zoom');
  });

  it('says so when the PDF can’t be made', async () => {
    jest.mocked(Print.printToFileAsync).mockRejectedValueOnce(new Error('no'));
    await open(lang);
    await fireEvent.press(screen.getByText(L.report.save));
    expect(await screen.findByText(L.report.failed)).toBeOnTheScreen();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });
});

describe('report HTML', () => {
  const t = (key: string, v?: Record<string, unknown>) => (v ? `${key} ${JSON.stringify(v)}` : key);

  it('includes the profile details, escapes free text and leaves out the email', async () => {
    const summary = await api.getHistorySummary('month');
    const html = reportHtml({ summary, user, t: t as never, lang: 'en', today: '2026-12-07' });
    expect(html).toContain('details.severity.severe');
    expect(html).toContain('&lt;b&gt;night&lt;/b&gt; cough');
    expect(html).not.toContain('<b>night</b>');
    expect(html).not.toContain('user@example.com');
    expect(html).toContain('report.doc.footer');
  });
});
