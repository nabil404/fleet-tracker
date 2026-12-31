import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { DepotFilter } from '@/components/list/depot-filter';
import { ListPanel } from '@/components/list/list-panel';
import { AddButton, ListToolbar } from '@/components/list/list-toolbar';
import { ListWithDetails } from '@/components/list/list-with-details';
import { Tabs } from '@/components/list/tabs';
import { useSearchText } from '@/hooks/search-text';
import { useDebounced } from '@/hooks/use-debounced';
import { useOpenRow } from '@/hooks/use-open-row';
import { DriverDetails } from '../components/DriverDetails';
import { DriverCards, DriverTable } from '../components/DriverRows';
import { SHOW, type ListSearch } from '../lib/search';
import { driverListQuery } from '../queries';

const route = getRouteApi('/_app/drivers/');

export function DriversPage() {
  const { t } = useTranslation(['drivers', 'common']);
  const { show = 'all', page = 1, depotId, driver: picked } = route.useSearch();
  const navigate = route.useNavigate();
  const { text, setText } = useSearchText();
  const q = useDebounced(text.trim());
  const result = useQuery(driverListQuery({ q, show, depotId, page }));
  const drivers = result.data?.data ?? [];
  const { openId, keepClosed } = useOpenRow(picked, drivers[0]?.id);

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });
  const open = (id: string) => change({ driver: id });

  return (
    <div className="@container flex flex-1 flex-col wide:gap-3">
      <ListToolbar
        label={t('searchLabel')}
        placeholder={t('search')}
        filters={
          <DepotFilter
            depotId={depotId}
            onPick={(id) => change({ depotId: id, page: undefined })}
          />
        }
        add={<AddButton to="/drivers/new" label={t('add')} />}
        text={text}
        onSearch={(typed) => {
          setText(typed);
          if (page > 1) change({ page: undefined });
        }}
      />
      <ListWithDetails
        picked={picked}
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
            filtered={q !== '' || show !== 'all' || !!depotId}
            noMatch={t('noMatch')}
            empty={t('empty')}
            onPage={(to) => change({ page: to })}
            onClear={() => {
              setText('');
              change({ show: undefined, depotId: undefined, page: undefined });
            }}
          >
            {(rows) => (
              <>
                <DriverTable rows={rows} openId={openId} auto={!picked} onOpen={open} />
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
              onClose={() => {
                keepClosed();
                change({ driver: undefined });
              }}
            />
          )
        }
      />
    </div>
  );
}
