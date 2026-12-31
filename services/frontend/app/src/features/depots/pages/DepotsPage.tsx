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
import { useIsManager } from '@/features/auth';
import { useSearchText } from '@/hooks/search-text';
import { useDebounced } from '@/hooks/use-debounced';
import { formatPlace } from '@/lib/format';
import { DepotMap } from '../components/DepotMap';
import { DepotCards, DepotTable } from '../components/DepotRows';
import type { ListSearch } from '../lib/search';
import { depotListQuery, depotQuery } from '../queries';

const route = getRouteApi('/_app/depots/');

export function DepotsPage() {
  const { t } = useTranslation('depots');
  const mayChange = useIsManager();
  const { page = 1, depot: picked } = route.useSearch();
  const navigate = route.useNavigate();
  const { text, setText } = useSearchText();
  const q = useDebounced(text.trim());
  const result = useQuery(depotListQuery({ q, page }));
  const depots = useMemo(() => result.data?.data ?? [], [result.data]);
  // Such as a depot from another page of the list, after Edit.
  const listed = depots.some(({ id }) => id === picked);
  const { data: other } = useQuery({
    ...depotQuery(picked ?? ''),
    enabled: !!picked && !!result.data && !listed,
  });
  const chosen = depots.find(({ id }) => id === picked) ?? (picked ? other : undefined) ?? depots[0];

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });
  const open = (id: string) => change({ depot: id });
  const total = result.data?.pagination.total;

  return (
    <div className="flex flex-1 flex-col wide:gap-3">
      <ListToolbar
        label={t('search')}
        add={mayChange && <AddButton to="/depots/new" label={t('add')} />}
        onSearch={() => {
          if (page > 1) change({ page: undefined });
        }}
      />
      <div
        className={cn(
          'flex flex-col gap-3 p-3 wide:grid wide:grid-cols-1 wide:items-start wide:p-0',
          // Also while the list loads, so that it does not get narrower when the map comes.
          (chosen || result.isPending) && 'wide:grid-cols-[minmax(0,1fr)_320px]',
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
            change({ page: undefined });
          }}
        >
          {(rows) => (
            <>
              <DepotTable rows={rows} openId={chosen?.id} onOpen={open} />
              <DepotCards rows={rows} onOpen={open} />
            </>
          )}
        </ListPanel>
        {chosen && (
          <DepotPanel
            depot={chosen}
            depots={depots}
            picked={picked}
            mayChange={mayChange}
            onOpen={open}
          />
        )}
      </div>
    </div>
  );
}

/** The depots on a map, and the address of the chosen one. */
function DepotPanel({
  depot,
  depots,
  picked,
  mayChange,
  onOpen,
}: {
  depot: DepotDetails;
  depots: DepotDetails[];
  picked: string | undefined;
  mayChange: boolean;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('depots');
  const panel = useRef<HTMLElement>(null);
  // On a phone the map is below the list, so it can be out of view.
  useEffect(() => {
    if (picked) panel.current?.scrollIntoView({ block: 'nearest' });
  }, [picked]);
  const pins = useMemo(() => {
    const shown = depots.some(({ id }) => id === depot.id) ? depots : [...depots, depot];
    return shown.map(({ id, name, location }) => ({ id, name, ...location }));
  }, [depots, depot]);
  return (
    <aside
      ref={panel}
      aria-label={t('location')}
      className="min-w-0 scroll-mb-3 overflow-hidden rounded-xl border bg-card wide:sticky wide:top-0"
    >
      <DepotMap label={t('map')} pins={pins} chosen={depot.id} onOpen={onOpen} />
      <DetailsBox>
        <h2 className="panel-title wrap-anywhere">{depot.name}</h2>
        <p className="body wrap-anywhere">{depot.address}</p>
        <p className="caption text-muted-foreground">{formatPlace(depot.location)}</p>
      </DetailsBox>
      {mayChange && (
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
