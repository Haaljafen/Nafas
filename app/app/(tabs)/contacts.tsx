import { useTranslation } from 'react-i18next';

import { Placeholder } from '@/components';

export default function ContactsScreen() {
  const { t } = useTranslation();
  return <Placeholder title={t('screens.contacts')} />;
}
