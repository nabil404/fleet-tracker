import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { InvitedRole } from '@tracker/types/company';
import { useTranslation } from 'react-i18next';
import { SelectField } from '@/components/form/select-field';
import { DepotFilter } from '@/components/list/depot-filter';
import { ListPanel } from '@/components/list/list-panel';
import { AddButton, ListToolbar } from '@/components/list/list-toolbar';
import { ListWithDetails } from '@/components/list/list-with-details';
import { Tabs } from '@/components/list/tabs';
import { useFirstLoad } from '@/hooks/page-loading';
import { useSearchText } from '@/hooks/search-text';
import { useDebounced } from '@/hooks/use-debounced';
import { roleKeys } from '@/i18n/status-keys';
import { UserDetails } from '../components/UserDetails';
import { UserCards, UserTable } from '../components/UserRows';
import { UserListSkeleton } from '../components/Skeletons';
import { ROLES, SHOW, type ListSearch } from '../lib/search';
import { userListQuery } from '../queries';

const route = getRouteApi('/_app/users/');

export function UsersPage() {
  const { t } = useTranslation(['users', 'common']);
  const { show = 'all', role, depotId: depotIds, page = 1, user: openId } = route.useSearch();
  const navigate = route.useNavigate();
  const { text, setText } = useSearchText();
  const q = useDebounced(text.trim());
  const result = useQuery(userListQuery({ q, show, role, depotIds, page }));
  const firstLoad = useFirstLoad(result.isPending);
  const users = result.data?.data ?? [];

  const change = (search: ListSearch) =>
    void navigate({
      search: (before) => ({ ...before, ...search }),
      replace: true,
      resetScroll: false,
    });
  const open = (id: string) => change({ user: id });

  if (firstLoad) return <UserListSkeleton />;
  return (
    <div className="@container flex flex-1 flex-col wide:gap-3">
      <ListToolbar
        label={t('search')}
        filters={
          <>
            <SelectField<InvitedRole | ''>
              label={t('columns.role')}
              hideLabel
              value={role ?? ''}
              options={[
                { id: '', label: t('allRoles') },
                ...ROLES.map((id) => ({ id, label: t(roleKeys[id]) })),
              ]}
              onPick={(id) => change({ role: id || undefined, page: undefined })}
            />
            <DepotFilter
              ofPeople
              depotIds={depotIds}
              onPick={(ids) => change({ depotId: ids, page: undefined })}
            />
          </>
        }
        add={<AddButton to="/users/new" label={t('add')} />}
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
            things="users"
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
            filtered={q !== '' || show !== 'all' || !!role || !!depotIds}
            noMatch={t('noMatch')}
            empty={t('empty')}
            onPage={(to) => change({ page: to })}
            onClear={() => {
              setText('');
              change({ show: undefined, role: undefined, depotId: undefined, page: undefined });
            }}
          >
            {(rows) => (
              <>
                <UserTable rows={rows} openId={openId} onOpen={open} />
                <UserCards rows={rows} onOpen={open} />
              </>
            )}
          </ListPanel>
        }
        details={
          openId && (
            <UserDetails
              key={openId}
              id={openId}
              known={users.find(({ id }) => id === openId)}
              onClose={() => change({ user: undefined })}
            />
          )
        }
      />
    </div>
  );
}
