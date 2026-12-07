/** Grey track with a white selected item (Sign in tabs, Settings language, Developer mock state). */
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors, fontFamily, type FontWeight, radius, shadows, spacing } from '@/theme';

import { Text } from './Text';

type Option<T extends string> = { value: T; label: string; leading?: ReactNode; /** Script of the label when it differs from the UI language (language names). */ lang?: 'en' | 'ar' };

type Props<T extends string> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  role?: 'tab' | 'radio';
};

export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel, role = 'radio' }: Props<T>) {
  return (
    <View
      accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'}
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', gap: spacing.xs, padding: spacing.xs, borderRadius: radius.field, backgroundColor: colors.segment }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        const weight: FontWeight = selected ? 'bold' : 'semibold';
        return (
          <Pressable
            key={o.value}
            accessibilityRole={role}
            accessibilityState={role === 'tab' ? { selected } : { checked: selected }}
            onPress={() => onChange(o.value)}
            style={{
              flex: 1,
              height: 44,
              flexDirection: 'row',
              gap: spacing.sm,
              borderRadius: radius.small,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? colors.card : 'transparent',
              boxShadow: selected ? shadows.segmentSelected : undefined,
            }}
          >
            {o.leading}
            <Text
              variant="section"
              weight={weight}
              color={selected ? colors.ink : colors.ink2}
              numberOfLines={1}
              style={o.lang ? { fontFamily: fontFamily(o.lang, weight) } : undefined}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
