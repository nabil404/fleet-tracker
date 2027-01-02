import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Tracker } from '@tracker/types/trackers';
import { useTranslation } from 'react-i18next';
import { SearchPicker } from '@/components/form/search-picker';
import { DetailsBox, DetailsPanel, LockNote } from '@/components/list/details-panel';
import { DetailsHeadSkeleton, DetailsSkeleton } from '@/components/list/details-skeleton';
import { Tabs } from '@/components/list/tabs';
import { EmptyPanel, Facts } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/auth';
import { useNow } from '@/hooks/use-now';
import { freeVehiclesFor, spareTrackersQuery, vehicleChoice, type Choice } from '@/lib/choices';
import { problemText, showProblem } from '@/lib/fleet-problems';
import { formatAgo } from '@/lib/format';
import { showDone } from '@/lib/toast';
import { trackerNumber } from '@/lib/tracker-number';
import { useTrackerLock } from '../hooks/use-tracker-lock';
import { trackerQuery, useLinkTracker, useReplaceTracker, useUpdateTracker } from '../queries';
import { TrackerHistory } from './TrackerHistory';
import { TrackerStatusLabel } from './TrackerStatusLabel';

/** `known` is the tracker from the list, to show while the details load. */
export function TrackerDetails({
  id,
  known,
  onClose,
  onReplaced,
}: {
  id: string;
  known: Tracker | undefined;
  onClose: () => void;
  onReplaced: (id: string) => void;
}) {
  const { t } = useTranslation(['trackers', 'common']);
  const [tab, setTab] = useState<'overview' | 'history'>('overview');
  const { data: tracker, error } = useQuery({ ...trackerQuery(id), placeholderData: known });

  return (
    <DetailsPanel
      label={t('details.label')}
      onClose={onClose}
      head={
        tracker ? (
          <div className="min-w-0">
            <h2 className="data panel-title wrap-anywhere">{trackerNumber(tracker)}</h2>
            <p className="caption text-muted-foreground">
              {tracker.phoneNumber
                ? t('details.phone', { phone: tracker.phoneNumber })
                : t('noPhone')}
            </p>
            <TrackerStatusLabel status={tracker.status} className="body mt-2" />
          </div>
        ) : (
          !error && <DetailsHeadSkeleton />
        )
      }
    >
      {tracker ? (
        <>
          <Tabs
            small
            label={t('common:details.tabs')}
            tabs={[
              { id: 'overview', name: t('common:details.overview') },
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
      ) : error ? (
        <EmptyPanel text={problemText(error)} />
      ) : (
        <DetailsSkeleton />
      )}
    </DetailsPanel>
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
  const { mayEdit, ownDepots } = useAccess();
  const depot = useTrackerLock()(tracker);
  const mayChange = mayEdit('fleet') && !depot;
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
      {mayChange && (
        <DetailsBox>
          <SearchPicker
            label={t('details.linkedVehicle')}
            value={vehicle && vehicleChoice(vehicle)}
            none={t('notLinked')}
            canPickNone
            disabled={link.isPending}
            query={freeVehiclesFor(ownDepots)}
            onPick={pickVehicle}
          />
          {status === 'waiting' && (
            <Button asChild>
              <Link
                from="/trackers"
                to="/trackers/$trackerId/setup"
                params={{ trackerId: id }}
                search={(search) => ({ ...search, step: 'app' })}
              >
                {t('details.continueSetup')}
              </Link>
            </Button>
          )}
        </DetailsBox>
      )}
      <Facts
        facts={[
          ...(mayChange
            ? []
            : [{ name: t('details.linkedVehicle'), value: vehicle?.name ?? t('notLinked') }]),
          {
            name: t('details.lastSignal'),
            value: lastSignal ? formatAgo(new Date(lastSignal.at), now) : t('never'),
            tone: status === 'offline' ? 'danger' : undefined,
          },
          { name: t('details.phoneFact'), value: tracker.phoneNumber ?? t('noPhone') },
        ]}
      />
      {mayChange && (
        <DetailsBox>
          <Button variant="secondary" asChild>
            <Link to="/trackers/$trackerId/edit" params={{ trackerId: id }} search={true}>
              {t('edit')}
            </Link>
          </Button>
          {vehicle && <Replace id={id} vehicleName={vehicle.name} onReplaced={onReplaced} />}
          <Button variant="secondary" busy={update.isPending} onClick={toggleFaulty}>
            {t(faulty ? 'details.markWorking' : 'details.markFaulty')}
          </Button>
        </DetailsBox>
      )}
      {depot && (
        <DetailsBox>
          <LockNote>{t('onlyIn', { depot })}</LockNote>
        </DetailsBox>
      )}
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
          <Button disabled={!spare} busy={replace.isPending} onClick={save}>
            {t('details.confirmReplace')}
          </Button>
        </>
      )}
    </>
  );
}
