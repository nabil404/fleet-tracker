import { useTranslation } from 'react-i18next';
import { FormColumns } from '@/components/form/form-page';
import { FieldsSkeleton, FormSkeleton } from '@/components/form/form-skeleton';
import { ListSkeleton } from '@/components/list/list-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccess } from '@/features/auth';
import { LIST } from '../lib/list-shape';
import { SHOW } from '../lib/search';

export function DriverListSkeleton() {
  const { t } = useTranslation('drivers');
  return (
    <ListSkeleton
      name={t('title')}
      filters={1}
      add={useAccess().mayEdit('fleet')}
      tabs={SHOW.length}
      opens="driver"
      shape={LIST}
      heading={(id) => t(`columns.${id}`)}
    />
  );
}

export function DriverFormSkeleton() {
  return (
    <FormSkeleton>
      <FormColumns
        left={
          <>
            <Panel className="flex flex-wrap items-center gap-4 p-4 wide:p-5">
              <Skeleton className="size-18 rounded-full" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="w-40" />
              </div>
              <Skeleton className="h-(--control-height) w-32 wide:ml-auto" />
            </Panel>
            <FieldsSkeleton title={130} fields={[64, 92, 42, 116]} />
          </>
        }
        right={
          <>
            <FieldsSkeleton title={70} fields={[84, 98, 76]} hintUnder={76} />
            <FieldsSkeleton title={104} fields={[46]} hintUnder={46} />
          </>
        }
      />
    </FormSkeleton>
  );
}
