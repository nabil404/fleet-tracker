import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useAccess } from '@/features/auth';
import { SelectField } from '@/components/form/select-field';
import { DepotFilter } from '@/components/list/depot-filter';
import { ListPanel } from '@/components/list/list-panel';
import { AddButton, ListToolbar } from '@/components/list/list-toolbar';
import { ListWithDetails } from '@/components/list/list-with-details';
import { Tabs } from '@/components/list/tabs';
import { useFirstLoad } from '@/hooks/page-loading';
import { useAddressSearch } from '@/hooks/use-address-search';
import { VehicleDetails } from '../components/VehicleDetails';
import { VehicleCards, VehicleTable } from '../components/VehicleRows';
import { VehicleListSkeleton } from '../components/Skeletons';
import { SHOW, VEHICLE_TYPES, type ListSearch } from '../lib/search';
import { vehicleListQuery } from '../queries';

const route = getRouteApi('/_app/vehicles/');

export function VehiclesPage() {
  const { t } = useTranslation(['vehicles', 'common']);
  const mayAdd = useAccess().mayEdit('fleet');
  const { q = '', show = 'all', page = 1, type, depotId: depotIds, vehicle: openId } = route.useSearch();
  const navigate = route.useNavigate();
  const result = useQuery(vehicleListQuery({ q, show, type, depotIds, page }));
  const firstLoad = useFirstLoad(result.isPending);
  const vehicles = result.data?.data ?? [];

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });
  const { text, setText } = useAddressSearch(q, (typed) =>
    change({ q: typed || undefined, page: undefined }),
  );
  const open = (id: string) => change({ vehicle: id });

  if (firstLoad) return <VehicleListSkeleton />;
  return (
    <div className="@container flex flex-1 flex-col wide:gap-3">
      <ListToolbar
        label={t('searchLabel')}
        placeholder={t('search')}
        filters={
          <>
            <SelectField
              label={t('typeFilter.label')}
              hideLabel
              value={type ?? ''}
              options={[
                { id: '', label: t('typeFilter.all') },
                ...VEHICLE_TYPES.map((each) => ({ id: each, label: t(`types.${each}`) })),
              ]}
              onPick={(id) => change({ type: id || undefined, page: undefined })}
            />
            <DepotFilter
              depotIds={depotIds}
              onPick={(ids) => change({ depotId: ids, page: undefined })}
            />
          </>
        }
        add={mayAdd && <AddButton to="/vehicles/new" label={t('add')} />}
        text={text}
        onSearch={setText}
      />
      <ListWithDetails
        openId={openId}
        list={
          <ListPanel
            title={t('title')}
            things="vehicles"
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
            filtered={q !== '' || show !== 'all' || !!type || !!depotIds}
            noMatch={t('noMatch')}
            empty={t(mayAdd ? 'empty' : 'emptyViewer')}
            onPage={(to) => change({ page: to })}
            onClear={() => {
              setText('');
              change({
                q: undefined,
                show: undefined,
                type: undefined,
                depotId: undefined,
                page: undefined,
              });
            }}
          >
            {(rows) => (
              <>
                <VehicleTable rows={rows} openId={openId} onOpen={open} />
                <VehicleCards rows={rows} onOpen={open} />
              </>
            )}
          </ListPanel>
        }
        details={
          openId && (
            <VehicleDetails
              key={openId}
              id={openId}
              known={vehicles.find(({ id }) => id === openId)}
              onClose={() => change({ vehicle: undefined })}
            />
          )
        }
      />
    </div>
  );
}
