import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import i18n, { initI18n } from '@/i18n';
import { isOnboarded, loadSession, useSession } from '@/session';
import { colors, fontAssets, fontFamily } from '@/theme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [ready, setReady] = useState(false);
  const onboarded = isOnboarded(useSession());

  useEffect(() => {
    Promise.allSettled([initI18n(), loadSession()]).finally(() => setReady(true));
  }, []);

  // A font failure falls back to the system font rather than blocking the app.
  if (!(fontsLoaded || fontError) || !ready) return null;

  return (
    <I18nextProvider i18n={i18n}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.surface },
          headerStyle: { backgroundColor: colors.surface },
          headerShadowVisible: false,
          headerTintColor: colors.teal,
          headerTitleStyle: { fontFamily: fontFamily(i18n.language, 'bold'), color: colors.ink },
        }}
      >
        {/* First launch: Welcome → Sign in → Profile → Add device. Adding the device opens Home. */}
        <Stack.Protected guard={!onboarded} redirectTo="/">
          <Stack.Screen name="welcome" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="add-device" />
        </Stack.Protected>
        {/* Later launches open Home. Signing out goes to Sign in. */}
        <Stack.Protected guard={onboarded} redirectTo="/welcome">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="event/[id]" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="report" />
          <Stack.Screen
            name="ask"
            options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }}
          />
          <Stack.Screen
            name="alert"
            options={{ presentation: 'fullScreenModal', gestureEnabled: false, contentStyle: { backgroundColor: colors.alertBg } }}
          />
        </Stack.Protected>
        {/* Optional details: after Your profile in onboarding, and from Settings. */}
        <Stack.Screen name="profile-details" />
        <Stack.Screen name="dev/preview" options={{ headerShown: true }} />
      </Stack>
    </I18nextProvider>
  );
}
