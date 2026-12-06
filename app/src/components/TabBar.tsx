/** Bottom navigation from the design: Home · History · Contacts · SOS (SOS always red). */
import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { colors, decisionColors, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { icon: IconName; label: string; danger?: boolean }> = {
  index: { icon: 'home', label: 'tabs.home' },
  history: { icon: 'clock', label: 'tabs.history' },
  contacts: { icon: 'people', label: 'tabs.contacts' },
  sos: { icon: 'sos', label: 'tabs.sos', danger: true },
};

export function TabBar({ state, emitter, navigateToTab, insets }: TabBarProps) {
  const { t } = useTranslation();

  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        gap: spacing.xs,
        paddingTop: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingBottom: Math.max(insets.bottom, spacing.md),
        backgroundColor: colors.card,
        borderTopWidth: 1,
        borderTopColor: colors.line,
      }}
    >
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        const color = tab.danger ? decisionColors.Leave.text : focused ? colors.teal : colors.ink2;
        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={t(tab.label)}
            onPress={onPress}
            style={{ flex: 1, minWidth: 0, height: 56, alignItems: 'center', justifyContent: 'center', gap: spacing.xs }}
          >
            <Icon name={tab.icon} size={24} color={color} />
            <Text variant="caption" weight={focused ? 'bold' : 'medium'} color={color} numberOfLines={1}>
              {t(tab.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
