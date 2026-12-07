/** Add your Nafas device: onboarding step 3 of 3 — QR (placeholder) or device ID, mode, name (design frame 4). */
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDevice, type DeviceMode, DEVICE_MODES } from '@/api';
import { Button, Icon, type IconName, ScreenHeader, StepProgress, Text, TextField, type TextFieldHandle } from '@/components';
import { updateSession } from '@/session';
import { colors, decisionColors, radius, spacing } from '@/theme';

const MODE_ICON: Record<DeviceMode, IconName> = { room: 'home', on_the_go: 'device' };
const PLACES = ['bedroom', 'livingRoom', 'majlis', 'car'] as const;

export default function AddDeviceScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [deviceId, setDeviceId] = useState('');
  const [mode, setMode] = useState<DeviceMode>('room');
  const [name, setName] = useState('');
  const [scanNote, setScanNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const idRef = useRef<TextFieldHandle>(null);

  const valid = deviceId.trim().length > 0 && name.trim().length > 0;

  const connect = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const device = await addDevice({ device_id: deviceId.trim(), name: name.trim(), mode });
      await updateSession({ device: { id: device.id, name: device.name, mode: device.mode } });
      router.replace('/');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  // QR scanning needs a camera module: placeholder until then, it points to the ID field.
  const scan = () => {
    setScanNote(true);
    idRef.current?.focus();
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + spacing.sm,
        paddingBottom: insets.bottom + spacing.sm,
        paddingHorizontal: spacing.x5l,
        gap: spacing.xl,
      }}
    >
      <ScreenHeader fallback="/profile" />
      <StepProgress step={3} />
      <Text variant="title" accessibilityRole="header">
        {t('device.title')}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('device.scanTitle')}. ${t('device.scanHint')}`}
        onPress={scan}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xl,
          paddingVertical: spacing.xl,
          paddingHorizontal: spacing.xxl,
          borderRadius: radius.chip,
          backgroundColor: colors.teal,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <View
          style={{ width: 48, height: 48, borderRadius: radius.iconButton, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="qr" size={28} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="button" weight="bold" color={colors.white}>
            {t('device.scanTitle')}
          </Text>
          <Text variant="label" weight="regular" color={colors.white} style={{ opacity: 0.9 }}>
            {t('device.scanHint')}
          </Text>
        </View>
        <Icon name="chevronForward" size={22} strokeWidth={2.2} color={colors.white} flipRTL />
      </Pressable>
      {scanNote ? (
        <Text variant="small" weight="regular" color={colors.tealDark} accessibilityLiveRegion="polite">
          {t('device.scanSoon')}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.ml }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
        <Text variant="label" weight="semibold" color={colors.ink2}>
          {t('device.or')}
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
      </View>

      <TextField
        ref={idRef}
        label={t('device.id')}
        icon="device"
        value={deviceId}
        onChangeText={setDeviceId}
        placeholder="NF-0000-XX"
        autoCapitalize="characters"
        autoCorrect={false}
      />

      <View style={{ gap: spacing.md }}>
        <Text variant="small" weight="semibold">
          {t('device.mode')}
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('device.mode')} style={{ flexDirection: 'row', gap: spacing.ml }}>
          {DEVICE_MODES.map((m) => {
            const selected = mode === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={`${t(`mode.${m}.label`)}, ${t(`mode.${m}.hint`)}`}
                onPress={() => setMode(m)}
                style={({ pressed }) => ({
                  flex: 1,
                  gap: spacing.sm,
                  padding: spacing.xl,
                  borderRadius: radius.chip,
                  borderWidth: selected ? 2 : 1.5,
                  borderColor: selected ? colors.teal : colors.line,
                  backgroundColor: selected ? colors.tealTint : colors.card,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Icon name={MODE_ICON[m]} size={26} color={colors.teal} />
                <Text variant="bodyStrong">{t(`mode.${m}.label`)}</Text>
                <Text variant="label" weight="regular" color={colors.ink2}>
                  {t(`mode.${m}.hint`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <TextField label={t('device.name')} value={name} onChangeText={setName} placeholder={t('device.namePlaceholder')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: -spacing.xs }}>
        {PLACES.map((p) => {
          const label = t(`device.places.${p}`);
          const selected = name === label;
          return (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setName(label)}
              style={{
                height: 36,
                paddingHorizontal: spacing.xl,
                justifyContent: 'center',
                borderRadius: radius.pill,
                borderWidth: 1.5,
                borderColor: selected ? colors.teal : colors.line,
                backgroundColor: selected ? colors.tealTint : colors.card,
              }}
            >
              <Text variant="small" weight="semibold">
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {failed ? (
        <Text variant="small" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {t('device.failed')}
        </Text>
      ) : null}

      <View style={{ flex: 1 }} />
      <Button label={t('device.connect')} onPress={connect} disabled={!valid} loading={busy} style={{ minHeight: 56 }} />
    </ScrollView>
  );
}
