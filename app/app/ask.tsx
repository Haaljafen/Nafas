/** "What do you see or smell?" — bottom sheet over Home; the answer is saved as a training label (design frame 6, issue #19). */
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type AnswerLabel, sendAnswer } from '@/api';
import { AnswerOptions, Button, Icon, Text } from '@/components';
import { useDeviceId } from '@/hooks/useDeviceId';
import { colors, decisionColors, radius, spacing } from '@/theme';

export default function AskSheet() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const deviceId = useDeviceId();
  const [label, setLabel] = useState<AnswerLabel | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const slide = useRef(new Animated.Value(600)).current;

  useEffect(() => {
    Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: true }).start();
  }, [slide]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const send = async () => {
    if (!label || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await sendAnswer(deviceId, { label, note: null });
      close();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('action.close')}
        onPress={close}
        style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.backdrop }}
      />
      <Animated.View
        accessibilityViewIsModal
        style={{
          transform: [{ translateY: slide }],
          backgroundColor: colors.card,
          borderTopLeftRadius: radius.sheet,
          borderTopRightRadius: radius.sheet,
          paddingTop: spacing.ml,
          paddingHorizontal: spacing.x4l,
          paddingBottom: Math.max(insets.bottom, spacing.x4l),
          gap: spacing.xxl,
        }}
      >
        <View style={{ width: 44, height: 5, borderRadius: radius.bar, backgroundColor: colors.handle, alignSelf: 'center' }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text variant="sheetTitle" accessibilityRole="header">
              {t('home.ask')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="sparkle" size={16} color={colors.teal} />
              <Text variant="section" weight="regular" color={colors.ink2} style={{ flexShrink: 1 }}>
                {t('ask.subtitle')}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('action.close')}
            onPress={close}
            style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={20} strokeWidth={2.2} color={colors.ink} />
          </Pressable>
        </View>

        <AnswerOptions value={label} onChange={setLabel} />

        {failed ? (
          <Text variant="small" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
            {t('ask.failed')}
          </Text>
        ) : null}

        <Button label={t('ask.send')} onPress={send} disabled={!label} loading={busy} style={{ minHeight: 56 }} />
      </Animated.View>
    </View>
  );
}
