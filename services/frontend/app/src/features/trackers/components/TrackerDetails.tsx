import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Tracker } from '@tracker/types/trackers';
import { cn } from 'cn';
import { XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatAgo } from '@/lib/format';
import { showDone } from '@/lib/toast';
import { useNow } from '../hooks/use-now';
import { problemText, showProblem } from '../lib/tracker-text';
import {
  freeVehiclesQuery,
  spareTrackersQuery,
  trackerQuery,
  useLinkTracker,
  useReplaceTracker,
  useUpdateTracker,
  vehicleChoice,
  type Choice,
} from '../queries';
import { EmptyPanel, Facts } from './Panel';
import { SearchPicker } from './SearchPicker';
import { StatusLabel } from './StatusLabel';
import { Tabs } from './Tabs';
import { TrackerHistory } from './TrackerHistory';

const boxClass = 'flex flex-col gap-2 border-t border-divider px-5 py-4';

/** `known` is the tracker from the list, to show while the details load. */
export function TrackerDetails({
  id,
  known,
  className,
  onClose,
  onReplaced,
}: {
  id: string;
  known: Tracker | undefined;
  className?: string;
  onClose: () => void;
  onReplaced: (id: string) => void;
}) {
  const { t } = useTranslation('trackers');
  const [tab, setTab] = useState<'overview' | 'history'>('overview');
  const { data: tracker, error } = useQuery({ ...trackerQuery(id), placeholderData: known });

  return (
    <aside
      aria-label={t('details.label')}
      className={cn('min-w-0 rounded-xl border bg-card', className)}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
        {tracker && (
          <div className="min-w-0">
            <h2 className="panel-title wrap-anywhere">{tracker.number}</h2>
            <p className="caption text-muted-foreground">
              {tracker.phoneNumber
                ? t('details.phone', { phone: tracker.phoneNumber })
                : t('noPhone')}
            </p>
            <StatusLabel status={tracker.status} className="body mt-2" />
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          aria-label={t('details.close')}
          onClick={onClose}
        >
          <XIcon aria-hidden className="size-5.5" strokeWidth={1.75} />
        </Button>
      </div>
      {tracker ? (
        <>
          <Tabs
            small
            label={t('details.tabs')}
            tabs={[
              { id: 'overview', name: t('details.overview') },
              { id: 'history', name: t('details.history') },
            ]}
            current={tab}
            onPick={setTab}
          />
          {tab === 'overview' ? (
            <Overview tracker={tracker} onReplaced={onReplaced} />
          ) : (
            <TrackerHistory id={id} />
          )}
        </>
      ) : (
        <EmptyPanel text={error ? problemText(error) : t('loading')} />
      )}
    </aside>
  );
}

function Overview({
  tracker,
  onReplaced,
}: {
  tracker: Tracker;
  onReplaced: (id: string) => void;
}) {
  const { t } = useTranslation('trackers');
  const now = useNow();
  const link = useLinkTracker(tracker.id);
  const update = useUpdateTracker(tracker.id);
  const { id, vehicle, status, lastSignal } = tracker;
  const faulty = status === 'faulty';

  const pickVehicle = (choice: Choice | null) =>
    link.mutate(choice?.id ?? null, {
      onSuccess: () =>
        showDone(choice ? t('done.linked', { vehicle: choice.label }) : t('done.unlinked')),
      onError: showProblem,
    });
  const toggleFaulty = () =>
    update.mutate(
      { faulty: !faulty },
      {
        onSuccess: () => showDone(t(faulty ? 'done.working' : 'done.faulty')),
        onError: showProblem,
      },
    );

  return (
    <>
      <div className={boxClass}>
        <SearchPicker
          label={t('details.linkedVehicle')}
          value={vehicle && vehicleChoice(vehicle)}
          none={t('notLinked')}
          canPickNone
          disabled={link.isPending}
          query={freeVehiclesQuery}
          onPick={pickVehicle}
        />
        {status === 'waiting' && (
          <Button asChild>
            <Link
              to="/trackers/$trackerId/setup"
              params={{ trackerId: id }}
              search={(search) => ({ ...search, step: 'app' })}
            >
              {t('details.continueSetup')}
            </Link>
          </Button>
        )}
      </div>
      <Facts
        facts={[
          {
            name: t('details.lastSignal'),
            value: lastSignal ? formatAgo(new Date(lastSignal.at), now) : t('never'),
            bad: status === 'offline',
          },
          { name: t('details.phoneFact'), value: tracker.phoneNumber ?? t('noPhone') },
        ]}
      />
      <div className={boxClass}>
        <Button variant="secondary" asChild>
          <Link to="/trackers/$trackerId/edit" params={{ trackerId: id }} search={(search) => search}>
            {t('edit')}
          </Link>
        </Button>
        {vehicle && <Replace id={id} vehicleName={vehicle.name} onReplaced={onReplaced} />}
        <Button variant="secondary" disabled={update.isPending} onClick={toggleFaulty}>
          {t(faulty ? 'details.markWorking' : 'details.markFaulty')}
        </Button>
      </div>
    </>
  );
}

/** Puts a spare tracker on the vehicle. The old one becomes faulty. */
function Replace({
  id,
  vehicleName,
  onReplaced,
}: {
  id: string;
  vehicleName: string;
  onReplaced: (id: string) => void;
}) {
  const { t } = useTranslation('trackers');
  const [open, setOpen] = useState(false);
  const [spare, setSpare] = useState<Choice | null>(null);
  const replace = useReplaceTracker(id);

  const save = () => {
    if (!spare) return;
    replace.mutate(spare.id, {
      onSuccess: (tracker) => {
        showDone(t('done.replaced', { vehicle: vehicleName }));
        onReplaced(tracker.id);
      },
      onError: showProblem,
    });
  };

  return (
    <>
      <Button
        variant="secondary"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setSpare(null);
        }}
      >
        {t('details.replace')}
      </Button>
      {open && (
        <>
          <SearchPicker
            label={t('details.newTrackerFor', { vehicle: vehicleName })}
            value={spare}
            none={t('details.chooseTracker')}
            query={spareTrackersQuery}
            onPick={setSpare}
          />
          <Button disabled={!spare || replace.isPending} onClick={save}>
            {t('details.confirmReplace')}
          </Button>
        </>
      )}
    </>
  );
}
