/** "What do you see or smell?" — placeholder until the sheet is built. */
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Placeholder } from '@/components';

export default function AskScreen() {
  const { t } = useTranslation();
  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <Placeholder title={t('home.ask')} withTopInset={false} />
    </>
  );
}
