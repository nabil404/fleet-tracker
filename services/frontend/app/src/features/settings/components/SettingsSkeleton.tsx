import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { BreadcrumbSkeleton } from '@/components/form/form-skeleton';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';

const TABS = [44, 54, 80, 52];
const FACTS = [220, 70, 96];

/** The Profile, which opens first. */
export function SettingsSkeleton() {
  const { t } = useTranslation('settings');
  return (
    <PageSkeleton name={t('title')} className="flex flex-col wide:gap-3">
      <div className="bg-card pb-2 wide:bg-transparent wide:pb-0">
        <BreadcrumbSkeleton />
      </div>
      <Panel className="m-3 overflow-hidden wide:m-0 wide:grid wide:min-h-110 wide:grid-cols-[220px_minmax(0,1fr)]">
        <div className="flex border-b wide:flex-col wide:border-r wide:border-b-0">
          {TABS.map((width, index) => (
            <span
              key={width}
              className={cn(
                'flex h-12 flex-[1_0_auto] items-center justify-center px-2 wide:flex-none wide:justify-start wide:px-5',
                index === 0 &&
                  'bg-tab-selected shadow-[inset_0_-3px_0_var(--brand)] wide:shadow-[inset_3px_0_0_var(--brand)]',
              )}
            >
              <Skeleton style={{ width }} />
            </span>
          ))}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 p-4 wide:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <Skeleton className="size-18 rounded-full" />
              <div className="flex min-w-0 flex-col gap-2">
                <Skeleton className="h-5 w-38" />
                <Skeleton className="w-42" />
              </div>
            </div>
            <Skeleton className="h-(--control-height) w-full wide:ml-auto wide:w-28" />
          </div>
          {FACTS.map((width) => (
            <div
              key={width}
              className="flex h-11.75 items-center gap-3 border-t border-divider px-4 wide:px-5"
            >
              <span className="w-21 shrink-0 wide:w-40">
                <Skeleton className="w-21" />
              </span>
              <Skeleton className="shrink" style={{ width }} />
            </div>
          ))}
        </div>
      </Panel>
    </PageSkeleton>
  );
}
