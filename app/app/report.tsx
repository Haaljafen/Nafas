/**
 * Report for your doctor (design: Report for your doctor – preview): pick the period and the report language,
 * see the page, then Save PDF or Share. The PDF is made on the phone and leaves it only when the user shares it.
 */
import * as Print from 'expo-print';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { getHistorySummary, type HistorySummary } from '@/api';
import { Button, Icon, ScreenHeader, SegmentedControl, Text } from '@/components';
import { localDate } from '@/i18n/time';
import { MAX_ROWS, REPORT_PERIODS, type ReportPeriod, reportHtml, seriousEvents } from '@/report/html';
import { useSession } from '@/session';
import { colors, decisionColors, radius, spacing } from '@/theme';

/** A4 in points; the preview keeps its shape. */
const PAGE = { width: 595, height: 842 };

export default function ReportScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const params = useLocalSearchParams<{ period?: string }>();
  const [period, setPeriod] = useState<ReportPeriod>(REPORT_PERIODS.includes(params.period as ReportPeriod) ? (params.period as ReportPeriod) : 'month');
  const [lang, setLang] = useState<'en' | 'ar'>(i18n.language === 'ar' ? 'ar' : 'en');
  const [summary, setSummary] = useState<HistorySummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const [previewWidth, setPreviewWidth] = useState(0);

  useEffect(() => {
    let live = true;
    setSummary(null);
    setFailed(false);
    getHistorySummary(period)
      .then((s) => live && setSummary(s))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [period]);

  const html = useMemo(() => (summary ? reportHtml({ summary, user, t: i18n.getFixedT(lang), lang, today: localDate() }) : null), [summary, user, lang, i18n]);
  const serious = summary ? Math.min(seriousEvents(summary).length, MAX_ROWS) : 0;

  /** Only runs on the user's tap: nothing is made or sent before that. */
  const exportPdf = async (kind: 'save' | 'share') => {
    if (!html || busy) return;
    setBusy(kind);
    setExportFailed(false);
    try {
      const { uri } = await Print.printToFileAsync({ html, width: PAGE.width, height: PAGE.height });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: kind === 'save' ? t('report.saveDialog') : t('report.shareDialog') });
    } catch {
      setExportFailed(true);
    } finally {
      setBusy(null);
    }
  };

  // The preview is the same page shrunk to the box with CSS zoom (no native transforms: they shift in RTL).
  const previewHtml = html && previewWidth > 0 ? html.replace('<meta name="viewport" content="width=595">', `<meta name="viewport" content="width=device-width, initial-scale=1"><style>html { zoom: ${previewWidth / PAGE.width}; }</style>`) : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: spacing.screenX, paddingBottom: insets.bottom + 30, gap: spacing.lg }}
    >
      <ScreenHeader title={t('report.title')} fallback="/history" />

      <Text variant="label" weight="semibold" color={colors.ink2}>
        {t('report.periodLabel')}
      </Text>
      <SegmentedControl accessibilityLabel={t('report.periodLabel')} value={period} onChange={setPeriod} options={REPORT_PERIODS.map((p) => ({ value: p, label: t(`report.period.${p}`) }))} />

      <Text variant="label" weight="semibold" color={colors.ink2}>
        {t('report.languageLabel')}
      </Text>
      <SegmentedControl
        accessibilityLabel={t('report.languageLabel')}
        value={lang}
        onChange={setLang}
        options={[
          { value: 'en', label: 'English', lang: 'en' },
          { value: 'ar', label: 'العربية', lang: 'ar' },
        ]}
      />

      <View
        onLayout={(e) => setPreviewWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={t('report.previewA11y')}
        style={{ width: '100%', aspectRatio: PAGE.width / PAGE.height, borderRadius: radius.small, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, overflow: 'hidden', marginTop: spacing.xs }}
      >
        {previewHtml ? (
          <WebView originWhitelist={['about:*']} source={{ html: previewHtml }} scrollEnabled={false} javaScriptEnabled={false} style={{ flex: 1, backgroundColor: colors.card }} />
        ) : failed ? (
          <Text variant="body" color={colors.ink2} style={{ padding: spacing.xl }}>
            {t('history.failedPeriod')}
          </Text>
        ) : (
          <ActivityIndicator color={colors.teal} style={{ flex: 1 }} />
        )}
      </View>

      {summary ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
          <View style={{ marginTop: 2 }}>
            <Icon name="document" size={16} color={colors.ink2} />
          </View>
          <Text variant="label" weight="regular" color={colors.ink2} style={{ flex: 1 }}>
            {t('report.includes', { count: serious })}
          </Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" icon="download" label={t('report.save')} onPress={() => exportPdf('save')} disabled={!html} loading={busy === 'save'} />
        </View>
        <View style={{ flex: 1 }}>
          <Button icon="share" label={t('report.share')} onPress={() => exportPdf('share')} disabled={!html} loading={busy === 'share'} />
        </View>
      </View>
      {exportFailed ? (
        <Text variant="label" weight="regular" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {t('report.failed')}
        </Text>
      ) : null}
    </ScrollView>
  );
}
