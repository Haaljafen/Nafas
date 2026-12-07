/** Labelled input from the design: white field, 1.5 pt border, optional icon and trailing item. */
import type { ComponentRef, ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, type TextInputProps, View } from 'react-native';

import { colors, fontFamily, radius, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type TextFieldHandle = ComponentRef<typeof TextInput>;

type Props = Omit<TextInputProps, 'style' | 'ref'> & {
  ref?: Ref<TextFieldHandle>;
  label: string;
  icon?: IconName;
  trailing?: ReactNode;
  /** "md" = onboarding (52 pt, 17 pt text); "sm" = contact form (46 pt, 16 pt text). */
  size?: 'md' | 'sm';
};

export function TextField({ label, icon, trailing, size = 'md', ref, ...input }: Props) {
  const { i18n } = useTranslation();
  const md = size === 'md';
  return (
    <View style={{ gap: md ? spacing.sm : spacing.xs, flex: md ? undefined : 1 }}>
      <Text variant={md ? 'small' : 'label'} weight="semibold">
        {label}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.ml,
          height: md ? 52 : 46,
          paddingHorizontal: spacing.xl,
          borderRadius: md ? radius.field : radius.iconButton,
          backgroundColor: colors.card,
          borderWidth: 1.5,
          borderColor: colors.line,
        }}
      >
        {icon ? <Icon name={icon} size={20} color={colors.ink2} /> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          {...input}
          style={{
            flex: 1,
            minWidth: 0,
            height: '100%',
            fontSize: md ? 17 : 16,
            fontFamily: fontFamily(i18n.language, 'regular'),
            color: colors.ink,
            textAlign: i18n.language === 'ar' ? 'right' : 'left',
          }}
        />
        {trailing}
      </View>
    </View>
  );
}
