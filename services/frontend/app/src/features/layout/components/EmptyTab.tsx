import { useTranslation } from 'react-i18next';

/** Stands in for a tab that is not built yet. */
export function EmptyTab() {
  const { t } = useTranslation('layout');
  return (
    <p className="body m-auto text-center text-muted-foreground">{t('emptyTab')}</p>
  );
}
