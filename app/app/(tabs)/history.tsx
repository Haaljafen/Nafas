import { useTranslation } from 'react-i18next';

import { Placeholder } from '@/components';

export default function HistoryScreen() {
  const { t } = useTranslation();
  return <Placeholder title={t('screens.history')} />;
}
