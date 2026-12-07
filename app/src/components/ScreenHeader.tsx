/** Top row of stacked screens: back button, title and an optional item at the end (design frames 2–4, 9, 12). */
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { colors, radius, sizes, spacing } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  title?: string;
  /** Hide the back button on top-level screens (tabs). */
  back?: boolean;
  /** Where to go when there is nothing to go back to (e.g. after a reload). */
  fallback?: string;
  right?: ReactNode;
};

export function ScreenHeader({ title, back = true, fallback = '/', right }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, height: 48 }}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('action.back')}
          hitSlop={4}
          onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
          style={({ pressed }) => ({
            width: sizes.touch,
            height: sizes.touch,
            borderRadius: radius.iconButton,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.line,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Icon name="chevronBack" size={22} strokeWidth={2.2} color={colors.ink} flipRTL />
        </Pressable>
      ) : null}
      <Text variant="screenTitle" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
        {title ?? ''}
      </Text>
      {right}
    </View>
  );
}
