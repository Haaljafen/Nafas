/**
 * Serious alert: full screen while the app is open, opened by Home for a Leave event (design frames 7, AR · Serious alert).
 * "I'm OK" stops the countdown to contacts; "Call 999" only opens the dialer when tapped — Nafas never calls by itself.
 */
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { acknowledgeAlert, type DeviceState, LEVELED_READINGS } from '@/api';
import { ALERT_COUNTDOWN_S } from '@/alerts';
import { Button, Icon, PollutionIcon, SimulatedBadge, Text } from '@/components';
import { callEmergency } from '@/emergency';
import { useDeviceId } from '@/hooks/useDeviceId';
import { useDeviceState } from '@/hooks/useDeviceState';
import { adviceText, reasonText } from '@/i18n/codes';
import { hasReliever } from '@/profile';
import { getSession } from '@/session';
import { clockTime, minutesSeconds } from '@/i18n/time';
import { colors, decisionColors, radius, spacing } from '@/theme';

const RING_R = 27;
const RING_C = 2 * Math.PI * RING_R;
const readingFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export default function SeriousAlertScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { state } = useDeviceState(useDeviceId());
  const [left, setLeft] = useState(ALERT_COUNTDOWN_S);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      const next = ALERT_COUNTDOWN_S - (Date.now() - started) / 1000;
      setLeft(Math.max(0, next));
      if (next <= 0) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, []);

  const imOk = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (state?.event_id) await acknowledgeAlert(state.event_id);
      router.canGoBack() ? router.back() : router.replace('/');
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.alertBg }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + spacing.xxs,
        paddingBottom: Math.max(insets.bottom, spacing.x4l),
        paddingHorizontal: 22,
        gap: spacing.x3l,
      }}
    >
      <StatusBar style="light" />
      {state ? <AlertBody state={state} /> : <ActivityIndicator color={colors.white} size="large" style={{ marginTop: 120 }} />}

      <View style={{ flex: 1 }} />

      <Countdown left={left} />

      {failed ? (
        <Text variant="small" color={colors.white} accessibilityLiveRegion="polite">
          {t('alert.okFailed')}
        </Text>
      ) : null}

      <Button variant="inverse" size="xl" icon="check" label={t('action.imOk')} onPress={imOk} loading={busy} />
      <Button
        variant="outlineOnColor"
        icon="phone"
        label={t('action.call999')}
        onPress={callEmergency}
        style={{ minHeight: 58, borderRadius: radius.large }}
      />
      <Text variant="label" weight="regular" color={colors.white} style={{ textAlign: 'center', opacity: 0.92 }}>
        {t('alert.neverDials')}
      </Text>
    </ScrollView>
  );
}

function AlertBody({ state }: { state: DeviceState }) {
  const { t } = useTranslation();
  const place = state.device.name;
  const reason = reasonText(t, state).replace(/[.。]\s*$/, '');
  // The reading to show: the first one that is high (rising first), else the first rising one.
  const key =
    LEVELED_READINGS.find((r) => state.levels[r] === 'high' && state.rising[r]) ??
    LEVELED_READINGS.find((r) => state.levels[r] === 'high') ??
    LEVELED_READINGS.find((r) => state.rising[r]);

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml, height: 44 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="bell" size={18} strokeWidth={2.2} color={colors.white} />
          <Text variant="small" weight="semibold" color={colors.white} numberOfLines={1} style={{ flexShrink: 1 }}>
            {`${clockTime(state.updated_at)} · ${place}`}
          </Text>
        </View>
        {state.simulated ? <SimulatedBadge tone="onColor" /> : null}
      </View>

      <View style={{ gap: spacing.xl, paddingTop: spacing.sm }}>
        <View style={{ width: 84, height: 84, borderRadius: radius.pill, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="leave" size={46} strokeWidth={2.4} color={decisionColors.Leave.bg} flipRTL />
        </View>
        <View accessible accessibilityRole="header" style={{ gap: spacing.xs }}>
          <Text variant="alertTitle" color={colors.white}>
            {t('alert.title')}
          </Text>
          <Text variant="screenTitle" weight="semibold" color={colors.white}>
            {t(`alert.detected.${state.type}`)}
          </Text>
        </View>
        <Text variant="reason" weight="regular" color={colors.white} style={{ lineHeight: 26 }}>
          {t('alert.body', { reason, place, advice: adviceText(t, state, hasReliever(getSession().user?.profile)) })}
        </Text>
        {key ? (
          <View
            style={{
              flexDirection: 'row',
              alignSelf: 'flex-start',
              alignItems: 'center',
              gap: spacing.md,
              height: 34,
              paddingHorizontal: spacing.lg,
              borderRadius: radius.small,
              backgroundColor: colors.onAlertChip,
            }}
          >
            <PollutionIcon type={state.type} size={18} color={colors.white} />
            <Text variant="small" weight="semibold" color={colors.white} style={{ writingDirection: 'ltr' }}>
              {`${t(`reading.${key}.label`)} ${readingFormat.format(state.readings[key])} ${t(`reading.${key}.unit`)}${state.rising[key] ? ' ↑' : ''}`}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );
}

function Countdown({ left }: { left: number }) {
  const { t } = useTranslation();
  const done = left <= 0;
  const time = minutesSeconds(left);
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xl,
        paddingVertical: spacing.xl,
        paddingHorizontal: spacing.xxl,
        borderRadius: radius.large,
        backgroundColor: colors.onAlertOverlay,
      }}
    >
      <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={64} height={64} style={{ position: 'absolute' }}>
          <Circle cx={32} cy={32} r={RING_R} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={6} />
          <Circle
            cx={32}
            cy={32}
            r={RING_R}
            fill="none"
            stroke={colors.white}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={`${RING_C * (left / ALERT_COUNTDOWN_S)} 400`}
            transform="rotate(-90 32 32)"
          />
        </Svg>
        <Text variant="section" weight="bold" color={colors.white} style={{ fontVariant: ['tabular-nums'] }}>
          {time}
        </Text>
      </View>
      <Text variant="body" weight="medium" color={colors.white} style={{ flex: 1 }}>
        {done ? t('alert.contactsTold') : t('alert.countdown', { time })}
      </Text>
    </View>
  );
}
