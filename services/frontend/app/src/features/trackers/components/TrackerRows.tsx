import type { Tracker } from '@tracker/types/trackers';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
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
import { formatAgo } from '@/lib/format';
import { trackerNumber } from '@/lib/tracker-number';
import { TrackerStatusLabel } from './TrackerStatusLabel';

function OpenTracker({ tracker, onOpen }: { tracker: Tracker; onOpen: (id: string) => void }) {
  const { t } = useTranslation('trackers');
  return (
    <OpenButton
      className="data ui-label"
      aria-label={t('open', { number: trackerNumber(tracker) })}
      onClick={() => onOpen(tracker.id)}
    >
      {trackerNumber(tracker)}
    </OpenButton>
  );
}

function VehicleName({ tracker: { vehicle } }: { tracker: Tracker }) {
  const { t } = useTranslation('trackers');
  return vehicle ? (
    <span className="data truncate">{vehicle.name}</span>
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

export function TrackerTable({ rows, openId, onOpen }: RowsProps<Tracker>) {
  const { t } = useTranslation('trackers');
  const now = useNow();
  return (
    <div className="hidden overflow-hidden wide:block">
      <Table className="min-w-200">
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
          {rows.map((tracker) => (
            <PickRow key={tracker.id} open={tracker.id === openId}>
              <TableCell role="rowheader">
                <OpenTracker tracker={tracker} onOpen={onOpen} />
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
                <TrackerStatusLabel status={tracker.status} />
              </TableCell>
              <TableCell>
                <LastSignal tracker={tracker} now={now} />
              </TableCell>
            </PickRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function TrackerCards({ rows, onOpen }: Pick<RowsProps<Tracker>, 'rows' | 'onOpen'>) {
  const now = useNow();
  return (
    <Cards>
      {rows.map((tracker) => (
        <Card key={tracker.id}>
          <div>
            <OpenTracker tracker={tracker} onOpen={onOpen} />
            <span className="caption text-muted-foreground">
              <LastSignal tracker={tracker} now={now} />
            </span>
          </div>
          <div className="body">
            <VehicleName tracker={tracker} />
            <TrackerStatusLabel status={tracker.status} />
          </div>
        </Card>
      ))}
    </Cards>
  );
}
