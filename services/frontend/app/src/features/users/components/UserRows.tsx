import type { User } from '@tracker/types/users';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { Initials } from '@/components/initials';
import { Card, Cards, OpenButton, PickRow, type RowsProps } from '@/components/list/rows';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useNow } from '@/hooks/use-now';
import { roleKeys } from '@/i18n/status-keys';
import { formatAgo } from '@/lib/format';
import { UserStatusLabel } from './UserStatusLabel';

function useTexts() {
  const { t } = useTranslation(['users', 'common']);
  const now = useNow();
  return {
    openLabel: ({ name }: User) => t('open', { name }),
    /** The first depot, and how many more there are. */
    depots: ({ depots }: User) => {
      if (!depots) return t('common:depotFilter.all');
      const [first, ...more] = depots;
      return more.length > 0
        ? t('depotAndMore', { depot: first.name, count: more.length })
        : first?.name;
    },
    lastActive: (user: User) => {
      if (!('joinedAt' in user)) return { text: t('never'), known: false };
      return user.lastActiveAt
        ? { text: formatAgo(new Date(user.lastActiveAt), now), known: true }
        : { text: t('notAvailable'), known: false };
    },
  };
}

export function UserTable({ rows, openId, onOpen }: RowsProps<User>) {
  const { t } = useTranslation(['users', 'common']);
  const texts = useTexts();
  return (
    <div className="@container hidden overflow-hidden wide:block">
      <Table className="min-w-240 @max-[921px]:min-w-200">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[18%]">{t('columns.user')}</TableHead>
            <TableHead className="w-[24%]">{t('columns.email')}</TableHead>
            <TableHead className="w-[18%]">{t('columns.role')}</TableHead>
            <TableHead className="w-[14%]">{t('columns.depot')}</TableHead>
            <TableHead className="w-[13%]">{t('columns.status')}</TableHead>
            <TableHead className="w-[13%] @max-[921px]:hidden">{t('columns.lastActive')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((user) => {
            const { id, name, email, role, depots, status } = user;
            const last = texts.lastActive(user);
            return (
              <PickRow key={id} open={id === openId}>
                <TableCell role="rowheader">
                  <div className="flex items-center gap-2">
                    <Initials name={name} size="size-7 text-xs" />
                    <OpenButton aria-label={texts.openLabel(user)} onClick={() => onOpen(id)}>
                      {name}
                    </OpenButton>
                  </div>
                </TableCell>
                <TableCell title={email}>{email}</TableCell>
                <TableCell>{t(roleKeys[role])}</TableCell>
                <TableCell title={depots?.map((depot) => depot.name).join(', ')}>
                  {texts.depots(user)}
                </TableCell>
                <TableCell>
                  <UserStatusLabel status={status} />
                </TableCell>
                <TableCell
                  className={cn('@max-[921px]:hidden', !last.known && 'text-muted-foreground')}
                >
                  {last.text}
                </TableCell>
              </PickRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export function UserCards({ rows, onOpen }: Pick<RowsProps<User>, 'rows' | 'onOpen'>) {
  const { t } = useTranslation(['users', 'common']);
  const texts = useTexts();
  return (
    <Cards>
      {rows.map((user) => {
        const { id, name, email, role, status } = user;
        return (
          <Card key={id}>
            <div>
              <div className="flex min-w-0 items-center gap-2">
                <Initials name={name} />
                <div className="min-w-0">
                  <OpenButton
                    className="row-title"
                    aria-label={texts.openLabel(user)}
                    onClick={() => onOpen(id)}
                  >
                    {name}
                  </OpenButton>
                  <span className="caption block truncate text-muted-foreground">
                    {t(roleKeys[role])}
                  </span>
                </div>
              </div>
              <UserStatusLabel status={status} className="body shrink-0" />
            </div>
            <div className="caption text-muted-foreground">
              <span className="min-w-0 truncate">{email}</span>
              <span className="shrink-0">{texts.lastActive(user).text}</span>
            </div>
          </Card>
        );
      })}
    </Cards>
  );
}
