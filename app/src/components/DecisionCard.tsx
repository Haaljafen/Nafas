import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Decision, LikelySource, PollutionClass } from '@/api/types';
import { decisionColors, radius, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { PollutionIcon } from './PollutionIcon';
import { Text } from './Text';

const DECISION_ICON: Record<Decision, IconName> = { Stay: 'stay', Careful: 'careful', Leave: 'leave' };

type Props = {
  decision: Decision;
  type: PollutionClass;
  /** 0–1 */
  confidence: number;
  /** Shown after the type ("Smoke or mist · bakhoor") only when not null. */
  likelySource?: LikelySource | null;
  /** "large" = Home (76 pt word); "compact" = component sheet / smaller places (56 pt). */
  size?: 'large' | 'compact';
};

export function DecisionCard({ decision, type, confidence, likelySource = null, size = 'large' }: Props) {
  const { t } = useTranslation();
  const c = decisionColors[decision];
  const large = size === 'large';
  const percent = Math.round(Math.min(Math.max(confidence, 0), 1) * 100);
  const typeText = likelySource
    ? `${t(`pollution.${type}`)} · ${t(`source.${likelySource}`)}`
    : t(`pollution.${type}`);

  return (
    <View
      accessible
      accessibilityRole="summary"
      accessibilityLabel={t('decision.a11y', {
        decision: t(`decision.${decision}`),
        type: typeText,
        confidence: percent,
      })}
      style={{
        backgroundColor: c.bg,
        borderRadius: radius.decision,
        paddingTop: large ? spacing.x3l : spacing.xxl,
        paddingBottom: large ? spacing.x4l : spacing.xxl,
        paddingHorizontal: large ? 22 : spacing.x3l,
        gap: large ? spacing.ml : spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml }}>
        <View
          style={{
            width: large ? 46 : 38,
            height: large ? 46 : 38,
            borderRadius: radius.pill,
            backgroundColor: c.iconBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={DECISION_ICON[decision]} size={large ? 26 : 22} color={c.fg} strokeWidth={2.4} />
        </View>
        <Text variant="section" color={c.fg}>
          {t('decision.rightNow')}
        </Text>
      </View>

      <Text
        variant={large ? 'decision' : 'decisionCompact'}
        color={c.fg}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {t(`decision.${decision}`)}
      </Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <PollutionIcon type={type} size={22} color={c.fg} />
        <Text variant={large ? 'cardType' : 'button'} color={c.fg} style={{ flexShrink: 1 }}>
          {typeText}
        </Text>
      </View>

      <View style={{ height: 1, backgroundColor: c.divider, marginVertical: spacing.xxs }} />

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="sparkle" size={16} color={c.fg} />
          <Text variant="small" color={c.fg} style={{ flex: 1 }}>
            {t('decision.aiConfidence')}
          </Text>
          <Text variant="section" weight="bold" color={c.fg}>
            {`${percent}%`}
          </Text>
        </View>
        <View style={{ height: 6, borderRadius: radius.bar, backgroundColor: c.divider }}>
          <View
            style={{ width: `${percent}%`, height: 6, borderRadius: radius.bar, backgroundColor: c.bar }}
          />
        </View>
      </View>
    </View>
  );
}
