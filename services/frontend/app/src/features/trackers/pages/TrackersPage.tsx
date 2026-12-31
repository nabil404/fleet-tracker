import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ListPanel } from '@/components/list/list-panel';
import { AddButton, ListToolbar } from '@/components/list/list-toolbar';
import { ListWithDetails } from '@/components/list/list-with-details';
import { Tabs } from '@/components/list/tabs';
import { useSearchText } from '@/hooks/search-text';
import { useDebounced } from '@/hooks/use-debounced';
import { useOpenRow } from '@/hooks/use-open-row';
import { TrackerDetails } from '../components/TrackerDetails';
import { TrackerCards, TrackerTable } from '../components/TrackerRows';
import { SHOW, type ListSearch } from '../lib/search';
import { trackersQuery } from '../queries';

const route = getRouteApi('/_app/trackers/');

export function TrackersPage() {
  const { t } = useTranslation(['trackers', 'common']);
  const { show = 'all', page = 1, tracker: picked } = route.useSearch();
  const navigate = route.useNavigate();
  const { text, setText } = useSearchText();
  const q = useDebounced(text.trim());
  const result = useQuery(trackersQuery({ q, show, page }));
  const trackers = result.data?.data ?? [];
  const { openId, keepClosed } = useOpenRow(picked, trackers[0]?.id);

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });
  const open = (id: string) => change({ tracker: id });

  return (
    <div className="@container flex flex-1 flex-col wide:gap-3">
      <ListToolbar
        label={t('searchLabel')}
        placeholder={t('searchPlaceholder')}
        add={<AddButton to="/trackers/new" label={t('add')} />}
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
            things="trackers"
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
            filtered={q !== '' || show !== 'all'}
            noMatch={t('noMatch')}
            empty={t('empty')}
            onPage={(to) => change({ page: to })}
            onClear={() => {
              setText('');
              change({ show: undefined, page: undefined });
            }}
          >
            {(rows) => (
              <>
                <TrackerTable rows={rows} openId={openId} auto={!picked} onOpen={open} />
                <TrackerCards rows={rows} onOpen={open} />
              </>
            )}
          </ListPanel>
        }
        details={
          openId && (
            <TrackerDetails
              key={openId}
              id={openId}
              known={trackers.find(({ id }) => id === openId)}
              onClose={() => {
                keepClosed();
                change({ tracker: undefined });
              }}
              onReplaced={open}
            />
          )
        }
      />
    </div>
  );
}
