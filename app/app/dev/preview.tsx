/** Dev: the base components in the current language, fed by the API layer. Opened from Settings → Developer. */
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { DECISIONS, type DeviceState, getDeviceState, LEVELED_READINGS, POLLUTION_CLASSES } from '@/api';
import { Button, DecisionCard, Icon, PollutionIcon, ReadingChip, SimulatedBadge, Text } from '@/components';
import { LANGUAGES, setLanguage } from '@/i18n';
import { adviceText, reasonText } from '@/i18n/codes';
import { hasReliever } from '@/profile';
import { getSession } from '@/session';
import { colors, radius, shadows, spacing } from '@/theme';

const PREVIEW_TYPE = { Stay: 'clean', Careful: 'stuffy', Leave: 'smoke' } as const;
const PREVIEW_CONFIDENCE = { Stay: 0.94, Careful: 0.82, Leave: 0.87 } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.lg }}>
      <Text variant="section" weight="bold" color={colors.ink2}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function ComponentPreview() {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<DeviceState | null>(null);

  useEffect(() => {
    getDeviceState('nafas-sim-01').then(setState).catch(() => setState(null));
  }, []);

  return (
    <>
      <Stack.Screen options={{ title: t('dev.componentPreview') }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.screenX, gap: spacing.x5l }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xl }}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 15,
              backgroundColor: colors.teal,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="logo" size={28} color={colors.white} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="screenTitle">{t('preview.title')}</Text>
            <Text variant="label" color={colors.ink2}>
              {t('preview.subtitle')}
            </Text>
          </View>
        </View>

        {/* Language: segmented control as on Welcome / Settings */}
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('language.choose')}
          style={{
            flexDirection: 'row',
            gap: spacing.xs,
            padding: spacing.xs,
            borderRadius: radius.field,
            backgroundColor: colors.segment,
          }}
        >
          {LANGUAGES.map((lang) => {
            const selected = i18n.language === lang;
            return (
              <Pressable
                key={lang}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => setLanguage(lang)}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: radius.small,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selected ? colors.card : 'transparent',
                  boxShadow: selected ? shadows.segmentSelected : undefined,
                }}
              >
                <Text variant="body" weight={selected ? 'bold' : 'medium'} color={selected ? colors.ink : colors.ink2}>
                  {t(`language.${lang}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {state ? (
          <Section title={t('preview.liveData')}>
            {state.simulated ? <SimulatedBadge /> : null}
            <DecisionCard
              decision={state.decision}
              type={state.type}
              likelySource={state.likely_source}
              confidence={state.confidence}
            />
            <Text variant="reason">{reasonText(t, state)}</Text>
            <Text variant="body" weight="medium">
              {adviceText(t, state, hasReliever(getSession().user?.profile))}
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.ml }}>
              {LEVELED_READINGS.map((r) => (
                <ReadingChip
                  key={r}
                  reading={r}
                  value={state.readings[r]}
                  level={state.levels[r]}
                  rising={state.rising[r]}
                  style={{ flex: 1 }}
                />
              ))}
            </View>
          </Section>
        ) : null}

        <Section title={t('preview.decisionCards')}>
          {DECISIONS.map((d) => (
            <DecisionCard key={d} decision={d} type={PREVIEW_TYPE[d]} confidence={PREVIEW_CONFIDENCE[d]} size="compact" />
          ))}
        </Section>

        <Section title={t('preview.pollutionTypes')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg }}>
            {POLLUTION_CLASSES.map((p) => (
              <View key={p} style={{ alignItems: 'center', gap: spacing.sm, width: 92 }}>
                <PollutionIcon type={p} tile />
                <Text variant="label" weight="semibold" style={{ textAlign: 'center' }}>
                  {t(`pollution.${p}`)}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title={t('preview.readingChips')}>
          <View style={{ flexDirection: 'row', gap: spacing.ml }}>
            <ReadingChip reading="pm25" value={6} level="good" style={{ flex: 1 }} />
            <ReadingChip reading="co2" value={1240} level="moderate" style={{ flex: 1 }} />
            <ReadingChip reading="pm25" value={96} level="high" rising style={{ flex: 1 }} />
          </View>
        </Section>

        <Section title={t('preview.badges')}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <SimulatedBadge />
            <View style={{ backgroundColor: colors.alertBg, padding: spacing.sm, borderRadius: radius.small }}>
              <SimulatedBadge tone="onColor" />
            </View>
          </View>
        </Section>

        <Section title={t('preview.buttons')}>
          <Button label={t('preview.primary')} />
          <Button label={t('preview.secondary')} variant="secondary" icon="eye" />
          <Button label={t('action.call999')} variant="dangerOutline" icon="phone" />
          <Button label={t('preview.danger')} variant="danger" icon="leave" />
          <View style={{ backgroundColor: colors.alertBg, padding: spacing.lg, borderRadius: radius.info, gap: spacing.ml }}>
            <Button label={t('action.imOk')} variant="inverse" size="xl" icon="check" />
            <Button label={t('action.call999')} variant="outlineOnColor" size="md" icon="phone" />
          </View>
        </Section>
      </ScrollView>
    </>
  );
}
