/** Settings (design frame 12): language, night mode, the device, sign out. The Developer section shows in dev builds only. */
import { useRouter } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DECISIONS, type Decision, type Device, getDevice, getMockScenario, getSettings, type Settings, setMockScenario, updateSettings } from '@/api';
import { apiConfig } from '@/api/config';
import { Icon, type IconName, ScreenHeader, SegmentedControl, SimulatedBadge, Text } from '@/components';
import { useDeviceId } from '@/hooks/useDeviceId';
import { type Language, setLanguage } from '@/i18n';
import { clearSession, useSession } from '@/session';
import { colors, decisionColors, radius, shadows, spacing } from '@/theme';

type Toggle = 'night_mode' | 'dim_device_light' | 'night_serious_only' | 'morning_summary';

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getSettings()
      .then((s) => live && setSettings(s))
      .catch(() => {}); // switches stay disabled until settings load
    return () => {
      live = false;
    };
  }, []);

  const toggle = async (key: Toggle, value: boolean) => {
    if (!settings) return;
    const before = settings;
    setSettings({ ...settings, [key]: value }); // flip at once; undo if the save fails
    setSaveFailed(false);
    try {
      setSettings(await updateSettings({ [key]: value }));
    } catch {
      setSettings(before);
      setSaveFailed(true);
    }
  };

  const chooseLanguage = (lang: Language) => {
    if (lang === i18n.language) return;
    updateSettings({ language: lang }).catch(() => {}); // the app's own choice is saved on the phone either way
    setLanguage(lang);
  };

  const signOut = () => {
    Alert.alert(t('settings.signOutConfirm'), t('settings.signOutBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.signOut'),
        style: 'destructive',
        onPress: async () => {
          await clearSession();
          // The guard first takes the app back to Welcome; then open Sign in on top (the language is already chosen).
          setTimeout(() => router.push({ pathname: '/sign-in', params: { mode: 'signin' } }), 0);
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingTop: insets.top, paddingHorizontal: spacing.screenX, paddingBottom: insets.bottom + 30, gap: spacing.ml }}
    >
      <ScreenHeader title={t('settings.title')} />

      <Heading>{t('settings.language')}</Heading>
      <SegmentedControl<Language>
        accessibilityLabel={t('settings.language')}
        value={i18n.language === 'ar' ? 'ar' : 'en'}
        onChange={chooseLanguage}
        options={[
          { value: 'en', label: 'English', lang: 'en' },
          { value: 'ar', label: 'العربية', lang: 'ar' },
        ]}
      />

      <Heading>{t('settings.nightTitle')}</Heading>
      <Card>
        <SwitchRow
          icon="moon"
          label={t('settings.night')}
          hint={settings ? t('settings.nightHours', { start: settings.night_start, end: settings.night_end }) : undefined}
          value={settings?.night_mode}
          onChange={(v) => toggle('night_mode', v)}
          first
        />
        <SwitchRow label={t('settings.dim')} value={settings?.dim_device_light} onChange={(v) => toggle('dim_device_light', v)} disabled={!settings?.night_mode} />
        <SwitchRow
          label={t('settings.seriousOnly')}
          hint={t('settings.seriousOnlyHint')}
          value={settings?.night_serious_only}
          onChange={(v) => toggle('night_serious_only', v)}
          disabled={!settings?.night_mode}
        />
        <SwitchRow label={t('settings.morning')} hint={t('settings.morningHint')} value={settings?.morning_summary} onChange={(v) => toggle('morning_summary', v)} />
      </Card>
      {saveFailed ? (
        <Text variant="small" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {t('settings.saveFailed')}
        </Text>
      ) : null}

      <Heading>{t('settings.profileSection')}</Heading>
      <ProfileRow />

      <Heading>{t('settings.device')}</Heading>
      <DeviceCard />

      <Pressable
        onPress={signOut}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.md,
          height: 52,
          marginTop: spacing.sm,
          borderRadius: radius.field,
          borderWidth: 1.5,
          borderColor: colors.line,
          backgroundColor: colors.card,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="signOut" size={20} color={decisionColors.Leave.text} flipRTL />
        <Text variant="body" weight="bold" color={decisionColors.Leave.text}>
          {t('settings.signOut')}
        </Text>
      </Pressable>

      {__DEV__ ? <DeveloperSection /> : null}
    </ScrollView>
  );
}

/** Condition and the optional details; opens Profile details to edit or clear them. */
function ProfileRow() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useSession();
  const condition = user?.condition ? t(`condition.${user.condition}.label`) : null;
  const severity = user?.profile?.severity ? t(`details.severity.${user.profile.severity}`) : null;
  const summary = [condition, severity ?? (user?.profile ? null : t('settings.noDetails'))].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/profile-details', params: { from: 'settings' } })}
      accessibilityRole="button"
      accessibilityLabel={`${t('settings.profileRow')}. ${summary}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg, paddingHorizontal: spacing.xxl, borderRadius: radius.large, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="body" weight="semibold">
          {t('settings.profileRow')}
        </Text>
        <Text variant="label" weight="regular" color={colors.ink2}>
          {summary}
        </Text>
      </View>
      <Icon name="chevronForward" size={20} color={colors.ink2} flipRTL />
    </Pressable>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <Text variant="small" weight="bold" color={colors.ink2} accessibilityRole="header" style={{ marginTop: spacing.xs }}>
      {children}
    </Text>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.large, paddingVertical: spacing.xs, paddingHorizontal: spacing.xxl }}>
      {children}
    </View>
  );
}

function SwitchRow({
  icon,
  label,
  hint,
  value,
  onChange,
  disabled = false,
  first = false,
}: {
  icon?: IconName;
  label: string;
  hint?: string;
  value: boolean | undefined;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  first?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line, opacity: disabled ? 0.5 : 1 }}>
      {icon ? (
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.tealTint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color={colors.teal} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Text variant="body" weight="semibold">
          {label}
        </Text>
        {hint ? (
          <Text variant="label" weight="regular" color={colors.ink2}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value ?? false}
        onValueChange={onChange}
        disabled={disabled || value === undefined}
        accessibilityLabel={label}
        accessibilityHint={hint}
        trackColor={{ true: colors.teal, false: colors.segment }}
        ios_backgroundColor={colors.segment}
      />
    </View>
  );
}

function DeviceCard() {
  const { t } = useTranslation();
  const deviceId = useDeviceId();
  const saved = useSession().device;
  const [device, setDevice] = useState<Device | null>(null);

  useEffect(() => {
    let live = true;
    getDevice(deviceId)
      .then((d) => live && setDevice(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [deviceId]);

  const name = saved?.name ?? device?.name;
  const mode = saved?.mode ?? device?.mode;

  return (
    <Card>
      <InfoRow label={t('settings.deviceName')} first>
        <Value>{name ?? '–'}</Value>
      </InfoRow>
      <InfoRow label={t('settings.deviceId')}>
        <Value ltr>{deviceId}</Value>
      </InfoRow>
      <InfoRow label={t('settings.mode')}>
        <Value>{mode ? t(`mode.${mode}.label`) : '–'}</Value>
      </InfoRow>
      <InfoRow label={t('settings.status')}>
        {device ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: device.online ? decisionColors.Stay.accent : colors.muted }} />
            <Value>{device.online ? t('home.online') : t('home.offline')}</Value>
          </View>
        ) : (
          <Value>–</Value>
        )}
      </InfoRow>
      <InfoRow label={t('settings.dataSource')}>{device ? device.simulated ? <SimulatedBadge /> : <Value>{t('settings.sensor')}</Value> : <Value>–</Value>}</InfoRow>
    </Card>
  );
}

function InfoRow({ label, children, first = false }: { label: string; children: ReactNode; first?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 44, paddingVertical: spacing.ml, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}>
      <Text variant="section" weight="regular" color={colors.ink2} style={{ flex: 1 }}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function Value({ children, ltr = false }: { children: string; ltr?: boolean }) {
  return (
    <Text variant="section" weight="semibold" style={ltr ? { writingDirection: 'ltr' } : undefined}>
      {children}
    </Text>
  );
}

/** Dev builds only: never shown in the release APK. */
function DeveloperSection() {
  const { t } = useTranslation();
  const router = useRouter();
  const [scenario, setScenario] = useState<Decision>(getMockScenario());
  const { useMock } = apiConfig();

  const choose = (d: Decision) => {
    setMockScenario(d);
    setScenario(d); // Home picks it up on its next 3 s poll
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <Text variant="section" weight="bold" color={colors.ink2} accessibilityRole="header">
        {t('dev.title')}
      </Text>

      {useMock ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="label" weight="semibold" color={colors.ink2}>
            {t('dev.mockState')}
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('dev.mockState')}
            style={{ flexDirection: 'row', gap: spacing.xs, padding: spacing.xs, borderRadius: radius.field, backgroundColor: colors.segment }}
          >
            {DECISIONS.map((d) => {
              const selected = scenario === d;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => choose(d)}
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
                  <View style={{ width: 10, height: 10, borderRadius: radius.pill, backgroundColor: decisionColors[d].bg }} />
                  <Text variant="body" weight={selected ? 'bold' : 'medium'} color={selected ? colors.ink : colors.ink2}>
                    {t(`decision.${d}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <Pressable
        onPress={() => router.push('/dev/preview')}
        accessibilityRole="link"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.lg,
          minHeight: 52,
          paddingHorizontal: spacing.xxl,
          borderRadius: radius.chip,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.line,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="logo" size={22} color={colors.teal} />
        <Text variant="body" weight="semibold" style={{ flex: 1 }}>
          {t('dev.componentPreview')}
        </Text>
      </Pressable>
    </View>
  );
}
