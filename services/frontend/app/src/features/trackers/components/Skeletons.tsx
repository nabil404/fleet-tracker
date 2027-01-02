import { useTranslation } from 'react-i18next';
import { FieldsSkeleton, FormSkeleton } from '@/components/form/form-skeleton';
import { ListSkeleton } from '@/components/list/list-skeleton';
import { PanelHeadSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccess } from '@/features/auth';
import { LIST } from '../lib/list-shape';
import { SHOW } from '../lib/search';

export function TrackerListSkeleton() {
  const { t } = useTranslation('trackers');
  return (
    <ListSkeleton
      name={t('title')}
      add={useAccess().mayEdit('fleet')}
      tabs={SHOW.length}
      opens="tracker"
      shape={LIST}
      heading={(id) => t(`columns.${id}`)}
    />
  );
}

export function TrackerFormSkeleton() {
  return (
    <FormSkeleton>
      <div className="flex flex-col items-start gap-3 p-3 *:w-full wide:p-0">
        <FieldsSkeleton className="max-w-180" title={70} fields={[96, 104]} hintUnder={96} />
        <Panel className="max-w-180">
          <PanelHeadSkeleton width={80} />
          <div className="flex flex-wrap items-center gap-4 p-5">
            <Skeleton className="w-65 flex-1" />
            <Skeleton className="h-(--control-height) w-40" />
          </div>
        </Panel>
      </div>
    </FormSkeleton>
  );
}

const STEPS = [1, 2, 3, 4];

/** Stands in for every step of Add Tracker. */
export function TrackerSetupSkeleton() {
  return (
    <FormSkeleton>
      <div className="@container">
        <div className="grid items-start gap-3 p-3 wide:p-0 @min-[861px]:grid-cols-[280px_minmax(0,1fr)]">
          <Panel className="flex items-center gap-2 p-4 wide:flex-col wide:items-stretch wide:gap-5 wide:p-5">
            {STEPS.map((step) => (
              <div key={step} className="flex items-center gap-3 wide:items-start">
                <Skeleton className="size-7 rounded-full" />
                <div className="hidden h-10 flex-col justify-center gap-2 wide:flex">
                  <Skeleton className="w-28" />
                  <Skeleton className="w-38" />
                </div>
              </div>
            ))}
          </Panel>
          <FieldsSkeleton title={120} fields={[46, 96]} hintUnder={46} />
        </div>
      </div>
    </FormSkeleton>
  );
}
