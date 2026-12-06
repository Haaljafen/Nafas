/** Stand-in for screens that are not built yet. */
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

import { Text } from './Text';

export function Placeholder({ title, withTopInset = true }: { title: string; withTopInset?: boolean }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.surface,
        paddingTop: (withTopInset ? insets.top : 0) + spacing.x4l,
        paddingHorizontal: spacing.screenX,
        gap: spacing.md,
      }}
    >
      <Text variant="screenTitle" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body" color={colors.ink2}>
        {t('placeholder.comingSoon')}
      </Text>
    </View>
  );
}
