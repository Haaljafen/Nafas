/**
 * Profile details (not in the design; same style as Your profile): optional extras after the condition.
 * Onboarding: Continue or Skip, then Add device. From Settings (?from=settings): Save or Clear.
 * Only whether there is a reliever inhaler — never medication names (app/AGENTS.md).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Profile, PROFILE_FOR, SEVERITIES, TRIGGERS, updateProfile } from '@/api';
import { Button, ScreenHeader, StepProgress, Text, TextField } from '@/components';
import { updateSession, useSession } from '@/session';
import { colors, decisionColors, radius, spacing } from '@/theme';

export const NOTES_MAX = 200;

/** Drops empty fields; null when nothing is left. */
export function cleanProfile(p: Profile): Profile | null {
  const out: Profile = {};
  if (p.for) out.for = p.for;
  if (p.severity) out.severity = p.severity;
  if (p.triggers?.length) out.triggers = p.triggers;
  if (p.has_reliever !== undefined) out.has_reliever = p.has_reliever;
  if (p.notes?.trim()) out.notes = p.notes.trim();
  return Object.keys(out).length ? out : null;
}

export default function ProfileDetailsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useSession();
  const fromSettings = useLocalSearchParams<{ from?: string }>().from === 'settings';
  const [draft, setDraft] = useState<Profile>(user?.profile ?? {});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const set = (patch: Partial<Profile>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setMessage(null);
  };
  const toggleTrigger = (x: (typeof TRIGGERS)[number]) => {
    const list = draft.triggers ?? [];
    set({ triggers: list.includes(x) ? list.filter((y) => y !== x) : [...list, x] });
  };

  const save = async (profile: Profile | null, done: string) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const saved = await updateProfile({ profile });
      await updateSession({ user: { ...user!, ...saved, profile } });
      if (fromSettings) {
        if (!profile) setDraft({});
        setMessage({ ok: true, text: done });
      } else {
        router.push('/add-device');
      }
    } catch {
      setMessage({ ok: false, text: t('details.failed') });
    } finally {
      setBusy(false);
    }
  };

  const onContinue = () => {
    const profile = cleanProfile(draft);
    if (!fromSettings && !profile) {
      router.push('/add-device'); // nothing given: same as Skip
      return;
    }
    save(profile, t('details.saved'));
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.sm, paddingHorizontal: spacing.x5l, gap: spacing.xl }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <ScreenHeader title={fromSettings ? t('details.title') : undefined} fallback={fromSettings ? '/settings' : '/profile'} />
      {fromSettings ? null : <StepProgress step={2} />}

      <View style={{ gap: spacing.xs }}>
        {fromSettings ? null : (
          <Text variant="title" accessibilityRole="header">
            {t('details.title')}
          </Text>
        )}
        <Text variant="body" color={colors.ink2}>
          {t('details.subtitle')}
        </Text>
      </View>

      <Group label={t('details.forLabel')}>
        {PROFILE_FOR.map((x) => (
          <Chip key={x} label={t(`details.for.${x}`)} on={draft.for === x} onPress={() => set({ for: draft.for === x ? undefined : x })} />
        ))}
      </Group>

      <Group label={t('details.severityLabel')}>
        {SEVERITIES.map((x) => (
          <Chip key={x} label={t(`details.severity.${x}`)} on={draft.severity === x} onPress={() => set({ severity: draft.severity === x ? undefined : x })} />
        ))}
      </Group>

      <Group label={t('details.triggersLabel')} multi>
        {TRIGGERS.map((x) => (
          <Chip key={x} multi label={t(`details.trigger.${x}`)} on={draft.triggers?.includes(x) ?? false} onPress={() => toggleTrigger(x)} />
        ))}
      </Group>

      <Group label={t('details.relieverLabel')}>
        {([true, false] as const).map((x) => (
          <Chip key={String(x)} label={x ? t('details.yes') : t('details.no')} on={draft.has_reliever === x} onPress={() => set({ has_reliever: draft.has_reliever === x ? undefined : x })} />
        ))}
      </Group>

      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: 'row' }}>
          <TextField size="sm" label={t('details.notesLabel')} placeholder={t('details.notesPlaceholder')} value={draft.notes ?? ''} onChangeText={(notes) => set({ notes })} maxLength={NOTES_MAX} multiline />
        </View>
        <Text variant="label" weight="regular" color={colors.ink2}>
          {t('details.noMedicine')}
        </Text>
      </View>

      {message ? (
        <Text variant="small" color={message.ok ? decisionColors.Stay.text : decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {message.text}
        </Text>
      ) : null}

      <View style={{ flex: 1 }} />
      <Button label={fromSettings ? t('details.save') : t('action.continue')} onPress={onContinue} loading={busy} style={{ minHeight: 56 }} />
      {fromSettings ? (
        <Button variant="dangerOutline" label={t('details.clear')} onPress={() => save(null, t('details.cleared'))} disabled={busy || !user?.profile} />
      ) : (
        <Button variant="secondary" label={t('details.skip')} onPress={() => router.push('/add-device')} disabled={busy} />
      )}
    </ScrollView>
  );
}

function Group({ label, multi = false, children }: { label: string; multi?: boolean; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="section" weight="bold">
        {label}
      </Text>
      <View accessibilityRole={multi ? undefined : 'radiogroup'} accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {children}
      </View>
    </View>
  );
}

function Chip({ label, on, multi = false, onPress }: { label: string; on: boolean; multi?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: on }}
      style={({ pressed }) => ({
        minHeight: 40,
        paddingHorizontal: spacing.xl,
        borderRadius: radius.pill,
        borderWidth: on ? 2 : 1.5,
        borderColor: on ? colors.teal : colors.line,
        backgroundColor: on ? colors.tealTint : colors.card,
        justifyContent: 'center',
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Text variant="label" weight={on ? 'bold' : 'semibold'} color={on ? colors.tealDark : colors.ink}>
        {label}
      </Text>
    </Pressable>
  );
}
