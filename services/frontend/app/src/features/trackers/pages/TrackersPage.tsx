import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { cn } from 'cn';
import { PlusIcon, SearchIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Pager } from '../components/Pager';
import { EmptyPanel, Panel } from '../components/Panel';
import { Tabs } from '../components/Tabs';
import { TrackerDetails } from '../components/TrackerDetails';
import { TrackerCards, TrackerTable } from '../components/TrackerRows';
import { useSearchText } from '../hooks/search-text';
import { useDebounced } from '../hooks/use-debounced';
import { lastPage } from '../lib/last-page';
import { SHOW, type ListSearch } from '../lib/search';
import { problemText } from '../lib/tracker-text';
import { trackersQuery } from '../queries';

const route = getRouteApi('/_app/trackers/');
/** The longest search the API takes. */
const MAX_SEARCH = 100;

export function TrackersPage() {
  const { t } = useTranslation('trackers');
  const { show = 'all', page = 1, tracker: picked } = route.useSearch();
  const navigate = route.useNavigate();
  const { text, setText } = useSearchText();
  const q = useDebounced(text.trim());
  const { data, error, refetch } = useQuery(trackersQuery({ q, show, page }));
  // A wide screen starts with the first tracker's details open.
  const [closed, setClosed] = useState(false);
  const details = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });

  // After a removal, or an old address.
  const last = data && lastPage(data.pagination);
  const tooFar = last !== undefined && data?.pagination.page === page && page > last;
  useEffect(() => {
    if (!tooFar) return;
    void navigate({
      search: (before) => ({ ...before, page: last > 1 ? last : undefined }),
      replace: true,
    });
  }, [tooFar, last, navigate]);

  const trackers = data?.data ?? [];
  const openId = picked ?? (closed ? undefined : trackers[0]?.id);

  // On a phone the details are above the list, so they can open out of view.
  useEffect(() => {
    if (picked) details.current?.scrollIntoView({ block: 'nearest' });
  }, [picked]);
  const filtered = q !== '' || show !== 'all';

  return (
    <div className="@container flex flex-1 flex-col wide:gap-3">
      <div className="flex min-h-17 items-center gap-3 border-b bg-card px-4 py-3 wide:min-h-13 wide:rounded-xl wide:border wide:p-2">
        <InputGroup className="flex-1 wide:max-w-85">
          <InputGroupAddon>
            <SearchIcon aria-hidden className="size-5" strokeWidth={1.75} />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label={t('searchLabel')}
            placeholder={t('searchPlaceholder')}
            maxLength={MAX_SEARCH}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (page > 1) change({ page: undefined });
            }}
          />
        </InputGroup>
        <Button
          className="w-(--control-height) px-0 wide:ml-auto wide:w-auto wide:px-4"
          aria-label={t('add')}
          asChild
        >
          <Link to="/trackers/new" search={(search) => search}>
            <PlusIcon aria-hidden className="size-5" strokeWidth={1.75} />
            <span className="hidden wide:inline">{t('add')}</span>
          </Link>
        </Button>
      </div>
      <div
        className={cn(
          'flex flex-col gap-3 p-3 wide:grid wide:grid-cols-1 wide:items-start wide:p-0',
          openId && '@min-[1291px]:grid-cols-[minmax(0,1fr)_320px]',
        )}
      >
        <Panel
          ref={list}
          aria-label={t('title')}
          className="scroll-mt-3 wide:col-start-1 wide:row-start-1"
        >
          <Tabs
            label={t('show')}
            tabs={SHOW.map((id) => ({ id, name: t(`tabs.${id}`), count: data?.counts[id] }))}
            current={show}
            onPick={(id) => change({ show: id === 'all' ? undefined : id, page: undefined })}
          />
          {trackers.length > 0 && (
            <>
              <TrackerTable trackers={trackers} openId={openId} auto={!picked} onOpen={(id) => change({ tracker: id })} />
              <TrackerCards trackers={trackers} onOpen={(id) => change({ tracker: id })} />
            </>
          )}
          {!data && (
            <EmptyPanel text={error ? problemText(error) : t('loading')}>
              {error && (
                <Button variant="secondary" onClick={() => void refetch()}>
                  {t('tryAgain')}
                </Button>
              )}
            </EmptyPanel>
          )}
          {data && trackers.length === 0 && !tooFar && (
            <EmptyPanel text={t(filtered ? 'noMatch' : 'empty')}>
              {filtered && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setText('');
                    change({ show: undefined, page: undefined });
                  }}
                >
                  {t('clearFilters')}
                </Button>
              )}
            </EmptyPanel>
          )}
          {data && trackers.length > 0 && (
            <Pager
              pagination={data.pagination}
              onPick={(to) => {
                change({ page: to > 1 ? to : undefined });
                // On a phone the list is long, and the pager is at its end.
                if (list.current && list.current.getBoundingClientRect().top < 0) {
                  list.current.scrollIntoView({ block: 'start' });
                }
              }}
            />
          )}
        </Panel>
        <div
          ref={details}
          className={cn(
            'order-first scroll-mt-3 wide:sticky wide:top-0 wide:z-10 wide:col-start-1 wide:row-start-1 wide:w-85 wide:justify-self-end @min-[1291px]:col-start-2 @min-[1291px]:block @min-[1291px]:w-auto @min-[1291px]:justify-self-stretch',
            // There it would cover a list that the person has not used yet.
            !picked && 'hidden wide:hidden',
          )}
        >
          {openId && (
            <TrackerDetails
              key={openId}
              id={openId}
              known={trackers.find(({ id }) => id === openId)}
              onClose={() => {
                setClosed(true);
                change({ tracker: undefined });
              }}
              onReplaced={(id) => change({ tracker: id })}
            />
          )}
        </div>
      </div>
    </div>
  );
}
