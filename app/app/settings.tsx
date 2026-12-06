/** Settings — placeholder until issue for the Settings screen; holds the dev tools for now. */
import { Link, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { DECISIONS, type Decision, getMockScenario, setMockScenario } from '@/api';
import { apiConfig } from '@/api/config';
import { Icon, Text } from '@/components';
import { colors, decisionColors, radius, shadows, spacing } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: spacing.screenX, gap: spacing.x5l }}
    >
      <Stack.Screen options={{ title: t('settings.title') }} />
      <Text variant="body" color={colors.ink2}>
        {t('placeholder.comingSoon')}
      </Text>
      {__DEV__ ? <DeveloperSection /> : null}
    </ScrollView>
  );
}

/** Dev builds only: never shown in the release APK. */
function DeveloperSection() {
  const { t } = useTranslation();
  const [scenario, setScenario] = useState<Decision>(getMockScenario());
  const { useMock } = apiConfig();

  const choose = (d: Decision) => {
    setMockScenario(d);
    setScenario(d); // Home picks it up on its next 3 s poll
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <Text variant="section" weight="bold" color={colors.ink2} accessibilityRole="header">
        {t('dev.title')}
      </Text>

      {useMock ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="label" weight="semibold" color={colors.ink2}>
            {t('dev.mockState')}
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('dev.mockState')}
            style={{ flexDirection: 'row', gap: spacing.xs, padding: spacing.xs, borderRadius: radius.field, backgroundColor: colors.segment }}
          >
            {DECISIONS.map((d) => {
              const selected = scenario === d;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => choose(d)}
                  style={{
                    flex: 1,
                    height: 44,
                    flexDirection: 'row',
                    gap: spacing.sm,
                    borderRadius: radius.small,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? colors.card : 'transparent',
                    boxShadow: selected ? shadows.segmentSelected : undefined,
                  }}
                >
                  <View style={{ width: 10, height: 10, borderRadius: radius.pill, backgroundColor: decisionColors[d].bg }} />
                  <Text variant="body" weight={selected ? 'bold' : 'medium'} color={selected ? colors.ink : colors.ink2}>
                    {t(`decision.${d}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <Link href="/dev/preview" asChild>
        <Pressable
          accessibilityRole="link"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.lg,
            minHeight: 52,
            paddingHorizontal: spacing.xxl,
            borderRadius: radius.chip,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.line,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Icon name="logo" size={22} color={colors.teal} />
          <Text variant="body" weight="semibold" style={{ flex: 1 }}>
            {t('dev.componentPreview')}
          </Text>
        </Pressable>
      </Link>
    </View>
  );
}
