import type { Tracker } from '@tracker/types/trackers';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAgo } from '@/lib/format';
import { useNow } from '../hooks/use-now';
import { StatusLabel } from './StatusLabel';

type Rows = {
  trackers: Tracker[];
  /** The id of the tracker whose details are open. */
  openId: string | undefined;
  /** The details opened by themselves, which happens only on a wide screen. */
  auto?: boolean;
  onOpen: (id: string) => void;
};

/** The button covers the whole row, so a click anywhere opens the details. */
function OpenButton({ tracker, onOpen }: { tracker: Tracker; onOpen: Rows['onOpen'] }) {
  const { t } = useTranslation('trackers');
  return (
    <button
      type="button"
      aria-label={t('open', { number: tracker.number })}
      onClick={() => onOpen(tracker.id)}
      className="ui-label block max-w-full truncate text-left outline-none after:absolute after:inset-0 after:-outline-offset-2 after:outline-ring focus-visible:after:outline-2"
    >
      {tracker.number}
    </button>
  );
}

function VehicleName({ tracker: { vehicle } }: { tracker: Tracker }) {
  const { t } = useTranslation('trackers');
  return vehicle ? (
    <span className="truncate">{vehicle.name}</span>
  ) : (
    <span className="text-muted-foreground">{t('notLinked')}</span>
  );
}

function LastSignal({ tracker, now }: { tracker: Tracker; now: Date }) {
  const { t } = useTranslation('trackers');
  const bad = tracker.status === 'offline' || tracker.status === 'faulty';
  const { lastSignal } = tracker;
  return (
    <span className={cn('whitespace-nowrap', bad && 'text-destructive')}>
      {lastSignal ? formatAgo(new Date(lastSignal.at), now) : t('never')}
    </span>
  );
}

export function TrackerTable({ trackers, openId, auto = false, onOpen }: Rows) {
  const { t } = useTranslation('trackers');
  const now = useNow();
  return (
    <div className="hidden overflow-hidden wide:block">
      <Table className="min-w-240">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[20%]">{t('columns.tracker')}</TableHead>
            <TableHead className="w-[18%]">{t('columns.phone')}</TableHead>
            <TableHead className="w-[20%]">{t('columns.vehicle')}</TableHead>
            <TableHead className="w-[24%]">{t('columns.status')}</TableHead>
            <TableHead className="w-[18%]">{t('columns.lastSignal')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {trackers.map((tracker) => (
            <TableRow
              key={tracker.id}
              data-state={tracker.id !== openId ? undefined : auto ? 'auto' : 'selected'}
              className="relative hover:bg-accent @min-[1291px]:data-[state=auto]:bg-accent"
            >
              <TableCell role="rowheader">
                <OpenButton tracker={tracker} onOpen={onOpen} />
              </TableCell>
              <TableCell>
                {tracker.phoneNumber ?? (
                  <span className="text-muted-foreground">{t('noPhone')}</span>
                )}
              </TableCell>
              <TableCell>
                <VehicleName tracker={tracker} />
              </TableCell>
              <TableCell>
                <StatusLabel status={tracker.status} />
              </TableCell>
              <TableCell>
                <LastSignal tracker={tracker} now={now} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** The same rows on a phone. */
export function TrackerCards({ trackers, onOpen }: Pick<Rows, 'trackers' | 'onOpen'>) {
  const now = useNow();
  return (
    <ul className="wide:hidden">
      {trackers.map((tracker) => (
        <li
          key={tracker.id}
          className="relative flex flex-col gap-2 border-t border-divider p-4 *:flex *:min-w-0 *:items-center *:justify-between *:gap-3"
        >
          <div>
            <OpenButton tracker={tracker} onOpen={onOpen} />
            <span className="caption text-muted-foreground">
              <LastSignal tracker={tracker} now={now} />
            </span>
          </div>
          <div className="body">
            <VehicleName tracker={tracker} />
            <StatusLabel status={tracker.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
