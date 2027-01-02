import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { Tracker, Vehicle } from '@tracker/types/trackers';
import { useTranslation } from 'react-i18next';
import { SearchPicker } from '@/components/form/search-picker';
import { FieldGrid } from '@/components/form/text-field';
import { EmptyPanel, Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/auth';
import { useSearchText } from '@/hooks/search-text';
import { freeVehiclesFor, vehicleChoice, type Choice } from '@/lib/choices';
import { problemText, showProblem } from '@/lib/fleet-problems';
import { showDone } from '@/lib/toast';
import { FirstSignal } from '../components/FirstSignal';
import { SetupFrame } from '../components/SetupFrame';
import { SetupGuide } from '../components/SetupGuide';
import { TrackerSetupSkeleton } from '../components/Skeletons';
import { useTrackerLock } from '../hooks/use-tracker-lock';
import type { SetupStep } from '../lib/search';
import { trackerQuery, useLinkTracker, vehicleForQuery } from '../queries';

const route = getRouteApi('/_app/trackers/$trackerId/setup');

/** Steps 2 to 4 of Add Tracker, for a tracker that exists. Continue Setup leads here too. */
export function TrackerSetupPage() {
  const { t } = useTranslation(['trackers', 'common']);
  const { trackerId } = route.useParams();
  const { step, vehicle: vehicleId } = route.useSearch();
  const { data: tracker, error } = useQuery(trackerQuery(trackerId));
  const { data: vehicleFor, isLoading } = useQuery({
    ...vehicleForQuery(vehicleId ?? ''),
    enabled: !!vehicleId,
  });
  const lockOf = useTrackerLock();
  const depot = tracker && lockOf(tracker);
  const why = error ? problemText(error) : depot && t('onlyIn', { depot });
  if (why && (!tracker || depot)) {
    return (
      <SetupFrame step={step} actions={null}>
        <Panel>
          <EmptyPanel text={why} />
        </Panel>
      </SetupFrame>
    );
  }
  if (!tracker || isLoading) return <TrackerSetupSkeleton />;
  return <Steps key={trackerId} tracker={tracker} step={step} vehicleFor={vehicleFor ?? null} />;
}

function Steps({
  tracker,
  step,
  vehicleFor,
}: {
  tracker: Tracker;
  step: SetupStep;
  /** Chosen until the person picks another one. */
  vehicleFor: Vehicle | null;
}) {
  const { t } = useTranslation(['trackers', 'common']);
  const navigate = route.useNavigate();
  const { setText } = useSearchText();
  const { ownDepots } = useAccess();
  const link = useLinkTracker(tracker.id);
  // Undefined until the person picks something. Null is Link Later.
  const [picked, setPicked] = useState<Choice | null>();
  const given = tracker.vehicle ?? vehicleFor;
  const vehicle = picked === undefined ? given && vehicleChoice(given) : picked;

  const goTo = (to: SetupStep) => void navigate({ search: (search) => ({ ...search, step: to }) });

  /** Opens the list at this tracker, without filters that could hide it. */
  const finish = () => {
    const number = tracker.numberEnd;
    showDone(t(tracker.lastSignal ? 'done.connected' : 'done.waiting', { number }));
    setText('');
    void navigate({ to: '/trackers', search: { tracker: tracker.id } });
  };
  const save = () => {
    if (vehicle?.id === tracker.vehicle?.id) finish();
    else link.mutate(vehicle?.id ?? null, { onSuccess: finish, onError: showProblem });
  };

  const back = (to: SetupStep) => (
    <Button variant="secondary" onClick={() => goTo(to)}>
      {t('form.back')}
    </Button>
  );
  const actions = {
    app: <Button onClick={() => goTo('signal')}>{t('form.next')}</Button>,
    signal: (
      <>
        {back('app')}
        <Button disabled={!tracker.lastSignal} onClick={() => goTo('vehicle')}>
          {t('form.next')}
        </Button>
      </>
    ),
    vehicle: (
      <>
        {back('signal')}
        <Button busy={link.isPending} onClick={save}>
          {t(link.isPending ? 'common:form.saving' : 'form.finish')}
        </Button>
      </>
    ),
  } satisfies Record<SetupStep, unknown>;

  return (
    <SetupFrame step={step} actions={actions[step]}>
      {step === 'app' && <SetupGuide id={tracker.id} />}
      {step === 'signal' && <FirstSignal tracker={tracker} onLater={save} />}
      {step === 'vehicle' && (
        <Panel aria-label={t('vehicle.title')}>
          <PanelHead title={t('vehicle.title')} note={t('vehicle.intro')} />
          <FieldGrid>
            <SearchPicker
              label={t('vehicle.label')}
              value={vehicle}
              none={t('vehicle.later')}
              canPickNone
              disabled={link.isPending}
              query={freeVehiclesFor(ownDepots)}
              onPick={setPicked}
            />
          </FieldGrid>
        </Panel>
      )}
    </SetupFrame>
  );
}
