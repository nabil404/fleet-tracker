import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { VehicleType } from '@tracker/types/vehicles';
import { useTranslation } from 'react-i18next';
import { useIsManager } from '@/features/auth';
import { SelectField } from '@/components/form/select-field';
import { DepotFilter } from '@/components/list/depot-filter';
import { ListPanel } from '@/components/list/list-panel';
import { AddButton, ListToolbar } from '@/components/list/list-toolbar';
import { ListWithDetails } from '@/components/list/list-with-details';
import { Tabs } from '@/components/list/tabs';
import { NativeSelectOption } from '@/components/ui/native-select';
import { useAddressSearch } from '@/hooks/use-address-search';
import { useOpenRow } from '@/hooks/use-open-row';
import { VehicleDetails } from '../components/VehicleDetails';
import { VehicleCards, VehicleTable } from '../components/VehicleRows';
import { SHOW, VEHICLE_TYPES, type ListSearch } from '../lib/search';
import { vehicleListQuery } from '../queries';

const route = getRouteApi('/_app/vehicles/');

export function VehiclesPage() {
  const { t } = useTranslation(['vehicles', 'common']);
  const isManager = useIsManager();
  const { q = '', show = 'all', page = 1, type, depotId, vehicle: picked } = route.useSearch();
  const navigate = route.useNavigate();
  const result = useQuery(vehicleListQuery({ q, show, type, depotId, page }));
  const vehicles = result.data?.data ?? [];
  const { openId, keepClosed } = useOpenRow(picked, vehicles[0]?.id);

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
              onChange={({ target }) =>
                change({ type: (target.value || undefined) as VehicleType | undefined, page: undefined })
              }
            >
              <NativeSelectOption value="">{t('typeFilter.all')}</NativeSelectOption>
              {VEHICLE_TYPES.map((each) => (
                <NativeSelectOption key={each} value={each}>
                  {t(`types.${each}`)}
                </NativeSelectOption>
              ))}
            </SelectField>
            <DepotFilter
              depotId={depotId}
              onPick={(id) => change({ depotId: id, page: undefined })}
            />
          </>
        }
        add={isManager && <AddButton to="/vehicles/new" label={t('add')} />}
        text={text}
        onSearch={setText}
      />
      <ListWithDetails
        picked={picked}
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
            filtered={q !== '' || show !== 'all' || !!type || !!depotId}
            noMatch={t('noMatch')}
            empty={t(isManager ? 'empty' : 'emptyViewer')}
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
                <VehicleTable rows={rows} openId={openId} auto={!picked} onOpen={open} />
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
              onClose={() => {
                keepClosed();
                change({ vehicle: undefined });
              }}
            />
          )
        }
      />
    </div>
  );
}
