import { useTranslation } from 'react-i18next';
import { FormColumns } from '@/components/form/form-page';
import { FieldSkeleton, FormSkeleton } from '@/components/form/form-skeleton';
import { ListPanelSkeleton, ToolbarSkeleton } from '@/components/list/list-skeleton';
import { PageSkeleton, PanelHeadSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useAccess } from '@/features/auth';
import { LIST } from '../lib/list-shape';

/** The size of DepotMap. */
const MapSkeleton = () => <Skeleton className="aspect-4/3 h-auto w-full rounded-none" />;

export function DepotListSkeleton() {
  const { t } = useTranslation('depots');
  return (
    <PageSkeleton name={t('title')} className="@container flex flex-1 flex-col wide:gap-3">
      <ToolbarSkeleton add={useAccess().mayEdit('depots')} />
      <div className="grid grid-cols-1 items-start gap-3 p-3 wide:p-0 beside:grid-cols-[minmax(0,1fr)_320px]">
        <ListPanelSkeleton
          head={<PanelHeadSkeleton width={150} />}
          shape={LIST}
          rows={4}
          heading={(id) => t(`columns.${id}`)}
        />
        <Panel className="overflow-hidden">
          <MapSkeleton />
        </Panel>
      </div>
    </PageSkeleton>
  );
}

const fieldsClass = 'grid gap-4 px-4 pb-4 wide:px-5 wide:pt-1 wide:pb-5';

export function DepotFormSkeleton() {
  return (
    <FormSkeleton>
      <FormColumns
        left={
          <Panel>
            <PanelHeadSkeleton width={110} />
            <div className={fieldsClass}>
              <FieldSkeleton width={40} />
              <FieldSkeleton width={54} />
            </div>
          </Panel>
        }
        right={
          <Panel>
            <PanelHeadSkeleton width={76} />
            <div className={`${fieldsClass} grid-cols-2`}>
              <div className="col-span-2 overflow-hidden rounded-lg border border-input">
                <MapSkeleton />
              </div>
              <Skeleton className="col-span-2 mb-1 h-(--control-height)" />
              <FieldSkeleton width={54} />
              <FieldSkeleton width={64} />
            </div>
          </Panel>
        }
      />
    </FormSkeleton>
  );
}
