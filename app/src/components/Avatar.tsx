/** Round initial for a contact (design: Contacts, SOS). Colour follows the contact's position in the list. */
import { View } from 'react-native';

import { colors, decisionColors } from '@/theme';

import { Text } from './Text';

const AVATAR_COLORS = [colors.teal, colors.simulatedFg, decisionColors.Careful.text];

type Props = {
  name: string;
  index: number;
  size?: number;
  /** White ring, for overlapping avatars. */
  ring?: boolean;
};

export function Avatar({ name, index, size = 42, ring = false }: Props) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: AVATAR_COLORS[index % AVATAR_COLORS.length],
        borderWidth: ring ? 2 : 0,
        borderColor: colors.white,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant={size < 40 ? 'small' : 'body'} weight="bold" color={colors.white}>
        {Array.from(name.trim())[0]?.toUpperCase() ?? '?'}
      </Text>
    </View>
  );
}
