/** Home: live air status for the user's device (design frames 5a–5c, AR · Home). */
import { Link, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { markAlertShown, shouldShowAlert } from '@/alerts';
import { type AdviceCode, type Decision, type DeviceState, LEVELED_READINGS } from '@/api';
import { Button, DecisionCard, Icon, type IconName, ReadingChip, SimulatedBadge, Text } from '@/components';
import { useDeviceState } from '@/hooks/useDeviceState';
import { useDeviceId } from '@/hooks/useDeviceId';
import { adviceText, reasonText } from '@/i18n/codes';
import { hasReliever, sensitiveNote } from '@/profile';
import { useSession } from '@/session';
import { updatedAgo } from '@/i18n/time';
import { colors, decisionColors, radius, sizes, spacing } from '@/theme';

// "What to do" tile icon follows the advice; unknown codes fall back to the decision.
const ADVICE_ICON: Record<AdviceCode, IconName> = {
  none_needed: 'check',
  ventilate: 'window',
  close_windows: 'window',
  leave_room_inhaler: 'inhaler',
  avoid_source: 'leave',
};
const DECISION_ADVICE_ICON: Record<Decision, IconName> = { Stay: 'check', Careful: 'window', Leave: 'inhaler' };

export default function HomeScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { state, error } = useDeviceState(useDeviceId());

  // Leave opens the full-screen serious alert, once per event, while the app is open.
  useEffect(() => {
    if (shouldShowAlert(state)) {
      markAlertShown(state.event_id);
      router.push('/alert');
    }
  }, [state, router]);

  if (!state) {
    return (
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.x5l, backgroundColor: colors.surface }}
      >
        <ActivityIndicator color={colors.teal} size="large" />
        {error ? (
          <Text variant="body" color={colors.ink2} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
            {t('home.cannotConnect')}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.ml,
        paddingHorizontal: spacing.screenX,
        paddingBottom: spacing.x4l,
        gap: spacing.lg,
      }}
    >
      <Header state={state} />

      {error ? (
        <Text variant="small" color={decisionColors.Careful.text} accessibilityLiveRegion="polite">
          {t('home.cannotUpdate')}
        </Text>
      ) : null}

      <DecisionCard
        decision={state.decision}
        type={state.type}
        likelySource={state.likely_source}
        confidence={state.confidence}
      />

      <WhyCard state={state} />

      <View style={{ flexDirection: 'row', gap: spacing.ml }}>
        {LEVELED_READINGS.map((r) => (
          <ReadingChip
            key={r}
            reading={r}
            value={state.readings[r]}
            level={state.levels[r]}
            rising={state.rising[r]}
            style={{ flex: 1 }}
          />
        ))}
      </View>

      <Button variant="secondary" icon="eye" label={t('home.ask')} onPress={() => router.push('/ask')} />
    </ScrollView>
  );
}

function Header({ state }: { state: DeviceState }) {
  const { t } = useTranslation();
  const online = state.device.online;
  const status = `${t(online ? 'home.online' : 'home.offline')} · ${updatedAgo(t, state.updated_at)}`;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml, minHeight: 48 }}>
      <View
        style={{
          width: sizes.touch,
          height: sizes.touch,
          borderRadius: radius.iconButton,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.line,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="device" size={22} color={colors.teal} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }} accessible accessibilityLabel={`${state.device.name}, ${status}`}>
        <Text variant="bodyStrong" numberOfLines={1} accessibilityRole="header">
          {state.device.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: radius.pill,
              backgroundColor: online ? decisionColors.Stay.accent : colors.muted,
            }}
          />
          <Text variant="caption" weight="regular" color={colors.ink2} numberOfLines={1} style={{ flexShrink: 1 }}>
            {status}
          </Text>
        </View>
      </View>
      {state.simulated ? <SimulatedBadge /> : null}
      <Link href="/settings" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings.title')}
          hitSlop={4}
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
          <Icon name="settings" size={22} color={colors.ink} />
        </Pressable>
      </Link>
    </View>
  );
}

function WhyCard({ state }: { state: DeviceState }) {
  const { t } = useTranslation();
  const { user } = useSession();
  const c = decisionColors[state.decision];
  const withInhaler = hasReliever(user?.profile);
  const adviceIcon = ADVICE_ICON[state.advice_code] ?? DECISION_ADVICE_ICON[state.decision];
  const icon = adviceIcon === 'inhaler' && !withInhaler ? 'leave' : adviceIcon;
  const note = sensitiveNote(state, user?.profile);

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: radius.info,
        borderWidth: 1,
        borderColor: colors.line,
        paddingVertical: spacing.xxl,
        paddingHorizontal: spacing.x3l,
        gap: spacing.lg,
      }}
    >
      <View style={{ gap: spacing.xxs }} accessible>
        <Text variant="label" weight="semibold" color={colors.ink2}>
          {t('home.why')}
        </Text>
        <Text variant="reason">{reasonText(t, state)}</Text>
      </View>
      <View style={{ height: 1, backgroundColor: colors.line }} />
      <View style={{ flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.small,
            backgroundColor: c.tint,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={22} color={c.text} />
        </View>
        <View style={{ flex: 1, gap: spacing.xxs }} accessible>
          <Text variant="label" weight="semibold" color={colors.ink2}>
            {t('home.whatToDo')}
          </Text>
          <Text variant="body" weight="medium">
            {adviceText(t, state, withInhaler)}
          </Text>
        </View>
      </View>
      {note ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.ml, paddingVertical: spacing.lg, paddingHorizontal: spacing.xl, borderRadius: radius.field, backgroundColor: colors.noteAmberBg }}
        >
          <Icon name="bell" size={18} color={decisionColors.Careful.text} />
          <Text variant="small" color={colors.noteAmberFg} style={{ flex: 1 }}>
            {note.kind === 'trigger' ? t('home.sensitiveTrigger', { trigger: t(`details.trigger.${note.trigger}`) }) : t('home.sensitiveSevere')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
