/** Small decision label: icon + Stay / Careful / Leave on the decision's tint (design: History). */
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Decision } from '@/api/types';
import { decisionColors, radius, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const ICON: Record<Decision, IconName> = { Stay: 'stay', Careful: 'careful', Leave: 'leave' };

export function DecisionPill({ decision }: { decision: Decision }) {
  const { t } = useTranslation();
  const c = decisionColors[decision];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        height: 28,
        paddingHorizontal: spacing.ml,
        borderRadius: radius.pill,
        backgroundColor: c.tint,
      }}
    >
      <Icon name={ICON[decision]} size={14} strokeWidth={2.6} color={c.text} flipRTL={decision === 'Leave'} />
      <Text variant="label" weight="bold" color={c.text} numberOfLines={1}>
        {t(`decision.${decision}`)}
      </Text>
    </View>
  );
}

export const DECISION_ICON = ICON;
