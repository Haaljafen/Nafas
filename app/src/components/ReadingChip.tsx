import { useTranslation } from 'react-i18next';
import { View, type ViewStyle } from 'react-native';

import type { ReadingKey, ReadingLevel } from '@/api/types';
import { colors, decisionColors, radius, spacing } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

type Tone = { border: string; borderWidth: number; dot: string; text: string };
// Tone follows the level: good = green, moderate = amber, high = red.
// The level word is always shown, so colour is never the only signal.
const LEVEL_TONE: Record<ReadingLevel, Tone> = {
  good: { border: colors.line, borderWidth: 1, dot: decisionColors.Stay.accent, text: decisionColors.Stay.text },
  moderate: { border: decisionColors.Careful.accent, borderWidth: 2, dot: decisionColors.Careful.accent, text: decisionColors.Careful.text },
  high: { border: decisionColors.Leave.accent, borderWidth: 2, dot: decisionColors.Leave.accent, text: decisionColors.Leave.text },
};

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

type Props = {
  reading: ReadingKey;
  value: number;
  level: ReadingLevel;
  /** Rising adds an up arrow and "· rising" to the level word. */
  rising?: boolean;
  style?: ViewStyle;
};

export function ReadingChip({ reading, value, level, rising = false, style }: Props) {
  const { t } = useTranslation();
  const tone = LEVEL_TONE[level];
  const label = t(`reading.${reading}.label`);
  const unit = t(`reading.${reading}.unit`);
  const levelText = t(`reading.level.${level}`);
  const statusText = rising ? t('reading.rising', { level: levelText }) : levelText;
  // The design keeps Western digits in Arabic too.
  const formatted = numberFormat.format(value);

  return (
    <View
      accessible
      accessibilityLabel={t('reading.a11y', { label, value: formatted, unit, status: statusText })}
      style={[
        {
          backgroundColor: colors.card,
          borderColor: tone.border,
          borderWidth: tone.borderWidth,
          borderRadius: radius.chip,
          paddingVertical: spacing.ml,
          paddingHorizontal: spacing.lg,
          gap: spacing.xxs,
          minWidth: 0,
        },
        style,
      ]}
    >
      <Text variant="label" color={colors.ink2} numberOfLines={1}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs }}>
        <Text variant="value" numberOfLines={1}>
          {formatted}
        </Text>
        <Text variant="caption" weight="regular" color={colors.ink2} numberOfLines={1}>
          {unit}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {rising ? (
          <Icon name="arrowUp" size={14} color={tone.text} strokeWidth={2.6} />
        ) : (
          <View style={{ width: 8, height: 8, borderRadius: radius.pill, backgroundColor: tone.dot }} />
        )}
        <Text variant="caption" color={tone.text} numberOfLines={1}>
          {statusText}
        </Text>
      </View>
    </View>
  );
}
