/**
 * SOS (design frame 8): hold the button for 3 seconds to text the confirmed contacts a live link.
 * "Call 999" opens the dialer on one tap — Nafas never calls by itself.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { type Contact, getContacts, sendSos } from '@/api';
import { Avatar, Button, Icon, type IconName, Text } from '@/components';
import { callEmergency } from '@/emergency';
import { useDeviceId } from '@/hooks/useDeviceId';
import { joinNames } from '@/i18n/list';
import { clockTime } from '@/i18n/time';
import { colors, decisionColors, radius, spacing } from '@/theme';

export const SOS_HOLD_MS = 3000;

const BUTTON = 236;
const RING = 16; // each of the two soft rings around the button
const SIZE = BUTTON + RING * 4;
const ARC_R = BUTTON / 2 + RING / 2;
const ARC_C = 2 * Math.PI * ARC_R;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Status = 'idle' | 'holding' | 'sending' | 'sent' | 'failed';

export default function SosScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const deviceId = useDeviceId();
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [sentAt, setSentAt] = useState<string | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Contacts can change on the Contacts tab, so reload each time SOS comes into view.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      getContacts()
        .then((list) => live && setContacts(list.contacts))
        .catch(() => live && setContacts([]));
      return () => {
        live = false;
      };
    }, []),
  );

  useEffect(() => () => clearHold(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const confirmed = (contacts ?? []).filter((c) => c.status === 'confirmed');
  const canSend = confirmed.length > 0 && status !== 'sending';

  function clearHold() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  }

  async function send() {
    clearHold();
    setStatus('sending');
    try {
      const sos = await sendSos({ device_id: deviceId });
      setSentAt(sos.sent_at);
      setStatus('sent');
    } catch {
      setStatus('failed');
    } finally {
      Animated.timing(progress, { toValue: 0, duration: 300, useNativeDriver: false }).start();
    }
  }

  function startHold() {
    if (!canSend) return;
    setStatus('holding');
    Animated.timing(progress, { toValue: 1, duration: SOS_HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start();
    holdTimer.current = setTimeout(send, SOS_HOLD_MS);
  }

  function endHold() {
    if (!holdTimer.current) return; // already sent, or never started
    clearHold();
    progress.stopAnimation();
    Animated.timing(progress, { toValue: 0, duration: 200, useNativeDriver: false }).start();
    setStatus((s) => (s === 'holding' ? 'idle' : s));
  }

  const buttonLabel = status === 'holding' ? t('sos.holding') : t('sos.hold');
  const names = joinNames(
    t,
    confirmed.map((c) => c.name),
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: spacing.screenX, paddingBottom: spacing.x5l, gap: spacing.xxl }}
    >
      <View style={{ height: 48, justifyContent: 'center' }}>
        <Text variant="screenTitle" accessibilityRole="header">
          {t('screens.sos')}
        </Text>
      </View>

      <Text variant="lead" color={colors.ink2}>
        <Trans i18nKey="sos.lead" components={{ b: <Text variant="lead" weight="bold" /> }} />
      </Text>

      <View style={{ alignItems: 'center', paddingTop: 44 - RING * 2, paddingBottom: 40 - RING * 2 }}>
        <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
          <View style={[ringStyle(SIZE), { backgroundColor: decisionColors.Leave.tint }]} />
          <View style={[ringStyle(BUTTON + RING * 2), { backgroundColor: colors.sosRingInner }]} />
          <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }} pointerEvents="none">
            <AnimatedCircle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={ARC_R}
              fill="none"
              stroke={decisionColors.Leave.bg}
              strokeWidth={RING}
              strokeDasharray={`${ARC_C} ${ARC_C}`}
              strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [ARC_C, 0] })}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          </Svg>
          <Pressable
            onPressIn={startHold}
            onPressOut={endHold}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t('sos.a11yLabel')}
            accessibilityHint={t('sos.a11yHint')}
            accessibilityState={{ disabled: !canSend, busy: status === 'sending' }}
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && canSend && send()}
            style={{
              width: BUTTON,
              height: BUTTON,
              borderRadius: BUTTON / 2,
              backgroundColor: canSend || status === 'sending' ? decisionColors.Leave.bg : colors.muted,
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.xs,
            }}
          >
            {status === 'sending' ? (
              <ActivityIndicator color={colors.white} size="large" />
            ) : (
              <>
                <Text color={colors.white} weight="bold" style={{ fontSize: 52, lineHeight: 60, letterSpacing: 2 }}>
                  SOS
                </Text>
                <Text variant="lead" weight="semibold" color={colors.white}>
                  {buttonLabel}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {status === 'sent' && sentAt ? (
        <Note icon="check" tone="ok" text={t('sos.sent', { time: clockTime(sentAt) })} />
      ) : status === 'failed' ? (
        <Note icon="careful" tone="error" text={t('sos.failed')} />
      ) : null}

      <Pressable
        onPress={() => router.navigate('/contacts')}
        accessibilityRole="button"
        accessibilityHint={t('sos.editContacts')}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.lg,
          paddingVertical: spacing.lg,
          paddingHorizontal: spacing.xl,
          borderRadius: radius.chip,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        {confirmed.length > 0 ? (
          <View style={{ flexDirection: 'row', paddingStart: spacing.md }}>
            {confirmed.slice(0, 3).map((c, i) => (
              <View key={c.id} style={{ marginStart: -spacing.md }}>
                <Avatar name={c.name} index={contacts!.indexOf(c)} size={34} ring />
              </View>
            ))}
          </View>
        ) : null}
        <Text variant="body" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
          {contacts === null ? ' ' : confirmed.length > 0 ? (
            <Trans i18nKey="sos.willGet" values={{ names }} components={{ b: <Text variant="body" weight="bold" style={{ fontSize: 15, lineHeight: 20 }} /> }} />
          ) : (
            t('sos.noContacts')
          )}
        </Text>
        <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevronForward" size={20} color={colors.ink2} flipRTL />
        </View>
      </Pressable>

      <Button variant="dangerOutline" icon="phone" label={t('action.call999')} onPress={callEmergency} style={{ minHeight: 58 }} />
      <Text variant="label" weight="regular" color={colors.ink2} style={{ textAlign: 'center', marginTop: -spacing.sm }}>
        {t('sos.oneTap')}
      </Text>
    </ScrollView>
  );
}

function ringStyle(size: number) {
  return { position: 'absolute' as const, width: size, height: size, borderRadius: size / 2 };
}

function Note({ icon, tone, text }: { icon: IconName; tone: 'ok' | 'error'; text: string }) {
  const c = tone === 'ok' ? { bg: decisionColors.Stay.tint, fg: decisionColors.Stay.text } : { bg: decisionColors.Leave.tint, fg: decisionColors.Leave.text };
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml, paddingVertical: spacing.ml, paddingHorizontal: spacing.xl, borderRadius: radius.field, backgroundColor: c.bg }}
    >
      <Icon name={icon} size={20} color={c.fg} />
      <Text variant="small" color={c.fg} style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}
