/** Your profile: onboarding step 2 of 3 — who Nafas watches the air for (design frame 3). Optional details follow. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Condition, CONDITIONS, updateProfile } from '@/api';
import { Button, Icon, ScreenHeader, StepProgress, Text } from '@/components';
import { updateSession, useSession } from '@/session';
import { colors, decisionColors, radius, spacing } from '@/theme';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useSession();
  const [condition, setCondition] = useState<Condition | null>(user?.condition ?? null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    if (!condition || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const saved = await updateProfile({ condition });
      await updateSession({ user: saved });
      router.push('/profile-details');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + spacing.sm,
        paddingBottom: insets.bottom + spacing.sm,
        paddingHorizontal: spacing.x5l,
        gap: spacing.xxl,
      }}
    >
      <ScreenHeader fallback="/sign-in" />
      <StepProgress step={2} />

      <View style={{ gap: spacing.xs }}>
        <Text variant="title" accessibilityRole="header">
          {t('profile.title')}
        </Text>
        <Text variant="body" color={colors.ink2}>
          {t('profile.subtitle')}
        </Text>
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel={t('profile.condition')} style={{ gap: spacing.md }}>
        {CONDITIONS.map((c) => {
          const selected = condition === c;
          return (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${t(`condition.${c}.label`)}, ${t(`condition.${c}.hint`)}`}
              onPress={() => setCondition(c)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xl,
                minHeight: 66,
                paddingHorizontal: spacing.xxl,
                paddingVertical: spacing.md,
                borderRadius: radius.chip,
                borderWidth: selected ? 2 : 1.5,
                borderColor: selected ? colors.teal : colors.line,
                backgroundColor: selected ? colors.tealTint : colors.card,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: radius.pill,
                  borderWidth: 2,
                  borderColor: selected ? colors.teal : colors.muted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {selected ? <View style={{ width: 12, height: 12, borderRadius: radius.pill, backgroundColor: colors.teal }} /> : null}
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text variant="button">{t(`condition.${c}.label`)}</Text>
                <Text variant="label" weight="regular" color={colors.ink2}>
                  {t(`condition.${c}.hint`)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: spacing.ml,
          paddingVertical: spacing.lg,
          paddingHorizontal: spacing.xl,
          borderRadius: radius.field,
          backgroundColor: colors.noteAmberBg,
        }}
      >
        <Icon name="bell" size={20} color={decisionColors.Careful.text} />
        <Text variant="small" weight="regular" color={colors.noteAmberFg} style={{ flex: 1, lineHeight: 20 }}>
          <Text variant="small" weight="bold" color={colors.noteAmberFg}>
            {t('profile.noteStrong')}
          </Text>{' '}
          {t('profile.note')}
        </Text>
      </View>

      {failed ? (
        <Text variant="small" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {t('profile.failed')}
        </Text>
      ) : null}

      <View style={{ flex: 1 }} />
      <Button label={t('action.continue')} onPress={save} disabled={!condition} loading={busy} style={{ minHeight: 56 }} />
    </ScrollView>
  );
}
