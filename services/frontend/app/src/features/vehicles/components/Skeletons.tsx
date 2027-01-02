import { useTranslation } from 'react-i18next';
import { FormColumns } from '@/components/form/form-page';
import { FieldsSkeleton, FieldSkeleton, FormSkeleton } from '@/components/form/form-skeleton';
import { ListSkeleton } from '@/components/list/list-skeleton';
import { PanelHeadSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccess } from '@/features/auth';
import { LIST } from '../lib/list-shape';
import { SHOW } from '../lib/search';

export function VehicleListSkeleton() {
  const { t } = useTranslation('vehicles');
  return (
    <ListSkeleton
      name={t('title')}
      filters={2}
      add={useAccess().mayEdit('fleet')}
      tabs={SHOW.length}
      opens="vehicle"
      shape={LIST}
      heading={(id) => t(`columns.${id}`)}
    />
  );
}

const PAPERS = [78, 50, 64, 86];

export function VehicleFormSkeleton() {
  return (
    <FormSkeleton>
      <FormColumns
        left={
          <>
            <FieldsSkeleton title={140} fields={[84, 34, 44, 116, 42, 68]} hintUnder={68} />
            <FieldsSkeleton title={96} fields={[40]} hintUnder={40} />
          </>
        }
        right={
          <>
            <Panel>
              <PanelHeadSkeleton width={64} />
              {PAPERS.map((width) => (
                <div
                  key={width}
                  className="grid gap-3 border-t border-divider px-4 py-4 wide:grid-cols-[minmax(0,1fr)_auto] wide:px-5"
                >
                  <FieldSkeleton width={width} hint />
                  <Skeleton className="h-(--control-height) w-40 wide:mt-6" />
                </div>
              ))}
            </Panel>
            <FieldsSkeleton title={70} fields={[96, 116]} />
            <FieldsSkeleton title={74} fields={[46]} hintUnder={46} />
          </>
        }
      />
    </FormSkeleton>
  );
}
