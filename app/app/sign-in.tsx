/** Sign in / Create account: onboarding step 1 of 3 (design frame 2). Mock login through src/api. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { login, register } from '@/api';
import { Button, Icon, ScreenHeader, SegmentedControl, StepProgress, Text, TextField, type TextFieldHandle } from '@/components';
import { updateSession } from '@/session';
import { colors, decisionColors, spacing } from '@/theme';

type Mode = 'create' | 'signin';
export const MIN_PASSWORD = 8;
const EMAIL = /^\S+@\S+\.\S+$/;

export default function SignInScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'signin' ? 'signin' : 'create');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const passwordRef = useRef<TextFieldHandle>(null);

  const passwordOk = password.length >= MIN_PASSWORD;
  const valid = EMAIL.test(email.trim()) && passwordOk;
  const creating = mode === 'create';

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const credentials = { email: email.trim(), password };
      const session = creating ? await register(credentials) : await login(credentials);
      // A new sign-in starts clean: the device is added again after the profile step.
      await updateSession({ token: session.access_token, user: session.user, device: null });
      router.push('/profile');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setFailed(false);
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
        gap: spacing.x4l,
      }}
    >
      <ScreenHeader fallback="/welcome" />
      <StepProgress step={1} />

      <View style={{ gap: spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {t(creating ? 'auth.createTitle' : 'auth.signInTitle')}
        </Text>
        <Text variant="body" color={colors.ink2}>
          {t(creating ? 'auth.createSubtitle' : 'auth.signInSubtitle')}
        </Text>
      </View>

      <SegmentedControl
        role="tab"
        accessibilityLabel={t('auth.title')}
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'signin', label: t('auth.tabSignIn') },
          { value: 'create', label: t('auth.tabCreate') },
        ]}
      />

      <TextField
        label={t('auth.email')}
        icon="mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />

      <View style={{ gap: spacing.sm }}>
        <TextField
          ref={passwordRef}
          label={t('auth.password')}
          icon="lock"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={creating ? 'new-password' : 'current-password'}
          textContentType={creating ? 'newPassword' : 'password'}
          returnKeyType="go"
          onSubmitEditing={submit}
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
              onPress={() => setShowPassword((v) => !v)}
              style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name={showPassword ? 'close' : 'eye'} size={20} color={colors.ink2} />
            </Pressable>
          }
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="check" size={16} strokeWidth={2.6} color={passwordOk ? decisionColors.Stay.accent : colors.muted} />
          <Text variant="label" weight="regular" color={colors.ink2}>
            {t('auth.passwordRule', { count: MIN_PASSWORD })}
          </Text>
        </View>
      </View>

      {failed ? (
        <Text variant="small" color={decisionColors.Leave.text} accessibilityLiveRegion="polite">
          {t(creating ? 'auth.createFailed' : 'auth.signInFailed')}
        </Text>
      ) : null}

      <View style={{ flex: 1 }} />

      <Button
        label={t(creating ? 'auth.tabCreate' : 'auth.tabSignIn')}
        onPress={submit}
        disabled={!valid}
        loading={busy}
        style={{ minHeight: 56 }}
      />
      <Text variant="section" weight="regular" color={colors.ink2} style={{ textAlign: 'center' }}>
        {t(creating ? 'welcome.haveAccount' : 'auth.newHere')}{' '}
        <Text
          variant="section"
          color={colors.teal}
          accessibilityRole="link"
          onPress={() => switchMode(creating ? 'signin' : 'create')}
          style={{ textDecorationLine: 'underline' }}
        >
          {t(creating ? 'auth.tabSignIn' : 'auth.tabCreate')}
        </Text>
      </Text>
    </ScrollView>
  );
}
