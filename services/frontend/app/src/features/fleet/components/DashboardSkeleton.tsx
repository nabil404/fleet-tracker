import { useTranslation } from 'react-i18next';
import { PageSkeleton } from '@/components/page-skeleton';

/** The box of the live map, in the colour of its ground. */
export function DashboardSkeleton() {
  const { t } = useTranslation('layout');
  return (
    <PageSkeleton
      name={t('tabs.dashboard')}
      className="min-h-80 flex-1 rounded-xl border bg-map-ground"
    >
      {null}
    </PageSkeleton>
  );
}
