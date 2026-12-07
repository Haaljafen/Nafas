/** Welcome: what Nafas does, Stay / Careful / Leave preview, language choice (design frames 1, AR · Welcome). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DECISIONS, type Decision } from '@/api';
import { Icon, type IconName, Text } from '@/components';
import { type Language, LANGUAGES, setLanguage } from '@/i18n';
import { colors, decisionColors, fontFamily, radius, spacing } from '@/theme';

const DECISION_ICON: Record<Decision, IconName> = { Stay: 'stay', Careful: 'careful', Leave: 'leave' };
// Switching between English and Arabic reloads the app (RTL); this flag carries the user on to Sign in afterwards.
const CONTINUE_KEY = 'nafas.welcomeContinue';

export default function WelcomeScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const lang: Language = i18n.language === 'ar' ? 'ar' : 'en';
  const other: Language = lang === 'ar' ? 'en' : 'ar';

  useEffect(() => {
    AsyncStorage.getItem(CONTINUE_KEY).then((flag) => {
      if (!flag) return;
      AsyncStorage.removeItem(CONTINUE_KEY);
      router.push('/sign-in');
    });
  }, [router]);

  const choose = async (lang: Language) => {
    await AsyncStorage.setItem(CONTINUE_KEY, '1');
    await setLanguage(lang); // reloads the app when the direction changes
    await AsyncStorage.removeItem(CONTINUE_KEY);
    router.push('/sign-in');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + 26,
        paddingBottom: insets.bottom + spacing.sm,
        paddingHorizontal: spacing.x5l,
        gap: 22,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <View
          style={{ width: 56, height: 56, borderRadius: 17, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="logo" size={33} color={colors.white} strokeWidth={2.2} />
        </View>
        <View accessible accessibilityRole="header" accessibilityLabel={t('app.name')}>
          {/* The name in the current language first, the other below (as in both design frames). */}
          <Text variant="screenTitle" style={{ fontFamily: fontFamily(lang, 'bold'), lineHeight: lang === 'ar' ? 36 : 29 }}>
            {t('app.name', { lng: lang })}
          </Text>
          <Text variant="body" color={colors.ink2} style={{ fontFamily: fontFamily(other, 'regular'), lineHeight: 24 }}>
            {t('app.name', { lng: other })}
          </Text>
        </View>
      </View>

      <View style={{ gap: spacing.lg, paddingTop: spacing.x3l }}>
        <Text variant="hero" accessibilityRole="header">
          {t('welcome.title')}
        </Text>
        <Text variant="lead" color={colors.ink2}>
          {t('welcome.subtitle')}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.ml }}>
        {DECISIONS.map((d) => (
          <View
            key={d}
            accessible
            accessibilityLabel={t(`decision.${d}`)}
            style={{
              flex: 1,
              minWidth: 0,
              backgroundColor: decisionColors[d].bg,
              borderRadius: radius.chip,
              paddingVertical: spacing.lg,
              paddingHorizontal: spacing.ml,
              alignItems: 'center',
              gap: spacing.sm,
            }}
          >
            <Icon name={DECISION_ICON[d]} size={24} color={decisionColors[d].fg} strokeWidth={2.4} flipRTL={d === 'Leave'} />
            <Text variant="bodyStrong" color={decisionColors[d].fg} numberOfLines={1}>
              {t(`decision.${d}`)}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ flex: 1 }} />

      <View style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="globe" size={18} color={colors.ink2} />
          <Text variant="small" weight="semibold" color={colors.ink2}>
            {t('language.choose')}
          </Text>
        </View>
        {LANGUAGES.map((lang) => {
          const selected = i18n.language === lang;
          return (
            <Pressable
              key={lang}
              accessibilityRole="button"
              accessibilityLanguage={lang}
              accessibilityState={{ selected }}
              onPress={() => choose(lang)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                height: 64,
                paddingHorizontal: spacing.x4l,
                borderRadius: radius.large,
                backgroundColor: selected ? colors.teal : colors.card,
                borderWidth: selected ? 2 : 1.5,
                borderColor: selected ? colors.teal : colors.line,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text
                variant="button"
                color={selected ? colors.white : colors.ink}
                style={{ fontSize: 19, fontFamily: fontFamily(lang, 'semibold') }}
              >
                {t(`language.${lang}`)}
              </Text>
              <Icon name="chevronForward" size={22} strokeWidth={2.2} color={selected ? colors.white : colors.ink2} flipRTL />
            </Pressable>
          );
        })}
      </View>

      <Text variant="section" weight="regular" color={colors.ink2} style={{ textAlign: 'center' }}>
        {t('welcome.haveAccount')}{' '}
        <Text
          variant="section"
          color={colors.teal}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'signin' } })}
          style={{ textDecorationLine: 'underline' }}
        >
          {t('welcome.signIn')}
        </Text>
      </Text>
    </ScrollView>
  );
}
