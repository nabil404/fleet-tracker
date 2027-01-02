import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import type { DepotDetails } from '@tracker/types/depots';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { DetailsBox } from '@/components/list/details-panel';
import { ListPanel } from '@/components/list/list-panel';
import { AddButton, ListToolbar } from '@/components/list/list-toolbar';
import { PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/auth';
import { useFirstLoad } from '@/hooks/page-loading';
import { useAddressSearch } from '@/hooks/use-address-search';
import { formatPlace } from '@/lib/format';
import { MapBoundary } from '@/lib/map/map-boundary';
import { DepotMap } from '../components/DepotMap';
import { DepotCards, DepotTable } from '../components/DepotRows';
import { DepotListSkeleton } from '../components/Skeletons';
import type { ListSearch } from '../lib/search';
import { depotListQuery, depotQuery } from '../queries';

const route = getRouteApi('/_app/depots/');

export function DepotsPage() {
  const { t } = useTranslation('depots');
  const mayChange = useAccess().mayEdit('depots');
  const { q = '', page = 1, depot: picked } = route.useSearch();
  const navigate = route.useNavigate();
  const result = useQuery(depotListQuery({ q, page }));
  const firstLoad = useFirstLoad(result.isPending);
  const depots = useMemo(() => result.data?.data ?? [], [result.data]);
  // Such as a depot from another page of the list, after Edit.
  const listed = depots.some(({ id }) => id === picked);
  const { data: other } = useQuery({
    ...depotQuery(picked ?? ''),
    enabled: !!picked && !!result.data && !listed,
  });
  const chosen = depots.find(({ id }) => id === picked) ?? (picked ? other : undefined);
  const hasMap = depots.length > 0 || !!chosen;

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });
  const { text, setText } = useAddressSearch(q, (typed) =>
    change({ q: typed || undefined, page: undefined }),
  );
  const open = (id: string) => change({ depot: id });
  const total = result.data?.pagination.total;

  if (firstLoad) return <DepotListSkeleton />;
  return (
    <div className="@container flex flex-1 flex-col wide:gap-3">
      <ListToolbar
        label={t('search')}
        add={mayChange && <AddButton to="/depots/new" label={t('add')} />}
        text={text}
        onSearch={setText}
      />
      <div
        className={cn(
          'grid grid-cols-1 items-start gap-3 p-3 wide:p-0',
          hasMap && 'beside:grid-cols-[minmax(0,1fr)_320px]',
        )}
      >
        <ListPanel
          title={t('title')}
          things="depots"
          head={
            <PanelHead
              title={t('all')}
              note={total === undefined ? undefined : t('count', { count: total })}
            />
          }
          page={page}
          result={result}
          filtered={q !== ''}
          noMatch={t('noMatch')}
          empty={t(mayChange ? 'empty' : 'emptyViewer')}
          onPage={(to) => change({ page: to })}
          onClear={() => {
            setText('');
            change({ q: undefined, page: undefined });
          }}
        >
          {(rows) => (
            <>
              <DepotTable rows={rows} openId={chosen?.id} onOpen={open} />
              <DepotCards rows={rows} onOpen={open} />
            </>
          )}
        </ListPanel>
        {hasMap && (
          <DepotPanel
            depot={chosen}
            depots={depots}
            mayChange={mayChange}
            onOpen={open}
          />
        )}
      </div>
    </div>
  );
}

/** The depots on a map, and the address of the one that the person chose. */
function DepotPanel({
  depot,
  depots,
  mayChange,
  onOpen,
}: {
  depot: DepotDetails | undefined;
  depots: DepotDetails[];
  mayChange: boolean;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('depots');
  const panel = useRef<HTMLElement>(null);
  const chosen = depot?.id;
  // Without room beside the list, the map is below it and can be out of view.
  useEffect(() => {
    if (chosen) panel.current?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);
  const pins = useMemo(() => {
    const listed = !depot || depots.some(({ id }) => id === depot.id);
    const shown = listed ? depots : [...depots, depot];
    return shown.map(({ id, name, location }) => ({ id, name, ...location }));
  }, [depots, depot]);
  return (
    <aside
      ref={panel}
      aria-label={t('location')}
      className="min-w-0 scroll-mb-3 overflow-hidden rounded-xl border bg-card beside:sticky beside:top-[calc(var(--toolbar-height)+12px)]"
    >
      <MapBoundary>
        <DepotMap label={t('map')} pins={pins} chosen={chosen} onOpen={onOpen} />
      </MapBoundary>
      {depot && (
        <DetailsBox>
          <h2 className="panel-title wrap-anywhere">{depot.name}</h2>
          <p className="body wrap-anywhere">{depot.address}</p>
          <p className="data caption text-muted-foreground">{formatPlace(depot.location)}</p>
        </DetailsBox>
      )}
      {depot && mayChange && (
        <DetailsBox>
          <Button variant="secondary" asChild>
            <Link to="/depots/$depotId/edit" params={{ depotId: depot.id }} search={true}>
              {t('edit')}
            </Link>
          </Button>
        </DetailsBox>
      )}
    </aside>
  );
}
