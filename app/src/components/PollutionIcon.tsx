import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { PollutionClass } from '@/api/types';
import { colors, radius, sizes } from '@/theme';

import { Icon } from './Icon';

type Props = {
  type: PollutionClass;
  size?: number;
  color?: string;
  /** Teal-tint rounded tile, as on the component sheet. The tile is announced to screen readers. */
  tile?: boolean;
};

export function PollutionIcon({ type, size, color = colors.teal, tile = false }: Props) {
  const { t } = useTranslation();
  if (!tile) return <Icon name={type} size={size ?? 22} color={color} />;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t(`pollution.${type}`)}
      style={{
        width: sizes.pollutionTile,
        height: sizes.pollutionTile,
        borderRadius: radius.chip,
        backgroundColor: colors.tealTint,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={type} size={size ?? 30} color={color} />
    </View>
  );
}
