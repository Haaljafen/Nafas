/** "Step 2 of 3" with a bar per step (onboarding, design frames 2–4). */
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { colors, radius, spacing } from '@/theme';

import { Text } from './Text';

export function StepProgress({ step, total = 3 }: { step: number; total?: number }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: spacing.md }} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: step }}>
      <Text variant="label" weight="semibold" color={colors.ink2}>
        {t('onboarding.step', { step, total })}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: radius.bar, backgroundColor: i < step ? colors.teal : colors.line }} />
        ))}
      </View>
    </View>
  );
}
