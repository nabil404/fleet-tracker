import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { DepotFilter } from '@/components/list/depot-filter';
import { ListPanel } from '@/components/list/list-panel';
import { AddButton, ListToolbar } from '@/components/list/list-toolbar';
import { ListWithDetails } from '@/components/list/list-with-details';
import { Tabs } from '@/components/list/tabs';
import { useAccess } from '@/features/auth';
import { useFirstLoad } from '@/hooks/page-loading';
import { useSearchText } from '@/hooks/search-text';
import { useDebounced } from '@/hooks/use-debounced';
import { DriverDetails } from '../components/DriverDetails';
import { DriverCards, DriverTable } from '../components/DriverRows';
import { DriverListSkeleton } from '../components/Skeletons';
import { SHOW, type ListSearch } from '../lib/search';
import { driverListQuery } from '../queries';

const route = getRouteApi('/_app/drivers/');

export function DriversPage() {
  const { t } = useTranslation(['drivers', 'common']);
  const { show = 'all', page = 1, depotId: depotIds, driver: openId } = route.useSearch();
  const mayAdd = useAccess().mayEdit('fleet');
  const navigate = route.useNavigate();
  const { text, setText } = useSearchText();
  const q = useDebounced(text.trim());
  const result = useQuery(driverListQuery({ q, show, depotIds, page }));
  const firstLoad = useFirstLoad(result.isPending);
  const drivers = result.data?.data ?? [];

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });
  const open = (id: string) => change({ driver: id });

  if (firstLoad) return <DriverListSkeleton />;
  return (
    <div className="@container flex flex-1 flex-col wide:gap-3">
      <ListToolbar
        label={t('searchLabel')}
        placeholder={t('search')}
        filters={
          <DepotFilter
            depotIds={depotIds}
            onPick={(ids) => change({ depotId: ids, page: undefined })}
          />
        }
        add={mayAdd && <AddButton to="/drivers/new" label={t('add')} />}
        text={text}
        onSearch={(typed) => {
          setText(typed);
          if (page > 1) change({ page: undefined });
        }}
      />
      <ListWithDetails
        openId={openId}
        list={
          <ListPanel
            title={t('title')}
            things="drivers"
            head={
              <Tabs
                label={t('common:list.show')}
                tabs={SHOW.map((id) => ({
                  id,
                  name: t(`tabs.${id}`),
                  count: result.data?.counts[id],
                }))}
                current={show}
                onPick={(id) => change({ show: id === 'all' ? undefined : id, page: undefined })}
              />
            }
            page={page}
            result={result}
            filtered={q !== '' || show !== 'all' || !!depotIds}
            noMatch={t('noMatch')}
            empty={t(mayAdd ? 'empty' : 'emptyViewer')}
            onPage={(to) => change({ page: to })}
            onClear={() => {
              setText('');
              change({ show: undefined, depotId: undefined, page: undefined });
            }}
          >
            {(rows) => (
              <>
                <DriverTable rows={rows} openId={openId} onOpen={open} />
                <DriverCards rows={rows} onOpen={open} />
              </>
            )}
          </ListPanel>
        }
        details={
          openId && (
            <DriverDetails
              key={openId}
              id={openId}
              known={drivers.find(({ id }) => id === openId)}
              onClose={() => change({ driver: undefined })}
            />
          )
        }
      />
    </div>
  );
}
