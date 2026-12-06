import { ActivityIndicator, Pressable, type ViewStyle } from 'react-native';

import { colors, decisionColors, radius, sizes, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonVariant =
  | 'primary' // teal
  | 'secondary' // white, grey border
  | 'danger' // solid red
  | 'dangerOutline' // white, red border ("Call 999")
  | 'inverse' // white on a red screen ("I'm OK" on the alert)
  | 'outlineOnColor'; // transparent, white border, on a red screen ("Call 999" on the alert)

type VariantStyle = { bg: string; fg: string; border?: string; borderWidth?: number };
const VARIANTS: Record<ButtonVariant, VariantStyle> = {
  primary: { bg: colors.teal, fg: colors.white },
  secondary: { bg: colors.card, fg: colors.ink, border: colors.line, borderWidth: 1.5 },
  danger: { bg: decisionColors.Leave.bg, fg: colors.white },
  dangerOutline: { bg: colors.card, fg: decisionColors.Leave.text, border: decisionColors.Leave.accent, borderWidth: 2 },
  inverse: { bg: colors.white, fg: decisionColors.Leave.text },
  outlineOnColor: { bg: 'transparent', fg: colors.white, border: colors.white, borderWidth: 2 },
};

const SIZES = {
  md: { height: sizes.buttonMd, radius: radius.chip, fontSize: 17, icon: 22 },
  lg: { height: sizes.buttonLg, radius: radius.large, fontSize: 21, icon: 24 },
  xl: { height: sizes.buttonXl, radius: radius.xl, fontSize: 24, icon: 26 },
} as const;

type Props = {
  /** Already translated: pass t('...'). */
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: keyof typeof SIZES;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  style?: ViewStyle;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled = false,
  loading = false,
  accessibilityHint,
  style,
}: Props) {
  const v = VARIANTS[variant];
  const s = SIZES[size];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.ml,
          width: '100%',
          minHeight: s.height,
          paddingHorizontal: spacing.xxl,
          borderRadius: s.radius,
          backgroundColor: v.bg,
          borderColor: v.border,
          borderWidth: v.borderWidth ?? 0,
          opacity: inactive ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={s.icon} color={v.fg} strokeWidth={size === 'md' ? 2 : 2.6} /> : null}
          <Text
            variant="button"
            weight={size === 'md' ? 'semibold' : 'bold'}
            color={v.fg}
            numberOfLines={1}
            style={{ fontSize: s.fontSize, lineHeight: Math.round(s.fontSize * 1.45) }}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}
