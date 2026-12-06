import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { colors, radius, spacing } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  /** "onColor" for the red alert screen. */
  tone?: 'default' | 'onColor';
};

/** Show whenever data comes from a simulated device (`simulated: true`). */
export function SimulatedBadge({ tone = 'default' }: Props) {
  const { t } = useTranslation();
  const fg = tone === 'onColor' ? colors.white : colors.simulatedFg;
  return (
    <View
      accessible
      accessibilityLabel={t('badge.simulatedA11y')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing.sm,
        height: 30,
        paddingHorizontal: 11,
        borderRadius: radius.pill,
        backgroundColor: tone === 'onColor' ? colors.onAlertBadge : colors.simulatedBg,
      }}
    >
      <Icon name="flask" size={15} color={fg} />
      <Text variant="label" weight="semibold" color={fg} numberOfLines={1}>
        {t('badge.simulated')}
      </Text>
    </View>
  );
}
