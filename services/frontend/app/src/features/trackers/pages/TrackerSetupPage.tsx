import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { Tracker } from '@tracker/types/trackers';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { showDone } from '@/lib/toast';
import { FirstSignal } from '../components/FirstSignal';
import { EmptyPanel, Panel, PanelHead } from '../components/Panel';
import { FieldGrid } from '../components/PhoneFields';
import { SearchPicker } from '../components/SearchPicker';
import { SetupFrame } from '../components/SetupFrame';
import { SetupGuide } from '../components/SetupGuide';
import { useSearchText } from '../hooks/search-text';
import type { SetupStep } from '../lib/search';
import { problemText, shortNumber, showProblem } from '../lib/tracker-text';
import {
  freeVehiclesQuery,
  trackerQuery,
  useLinkTracker,
  vehicleChoice,
  type Choice,
} from '../queries';

const route = getRouteApi('/_app/trackers/$trackerId/setup');

/** Steps 2 to 4 of Add Tracker, for a tracker that exists. Continue Setup leads here too. */
export function TrackerSetupPage() {
  const { t } = useTranslation('trackers');
  const { trackerId } = route.useParams();
  const { step } = route.useSearch();
  const { data: tracker, error } = useQuery(trackerQuery(trackerId));
  if (!tracker) {
    return (
      <SetupFrame step={step} actions={null}>
        <Panel>
          <EmptyPanel text={error ? problemText(error) : t('loading')} />
        </Panel>
      </SetupFrame>
    );
  }
  return <Steps key={trackerId} tracker={tracker} step={step} />;
}

function Steps({ tracker, step }: { tracker: Tracker; step: SetupStep }) {
  const { t } = useTranslation('trackers');
  const navigate = route.useNavigate();
  const { setText } = useSearchText();
  const link = useLinkTracker(tracker.id);
  // Undefined until the person picks something. Null is Link Later.
  const [picked, setPicked] = useState<Choice | null>();
  const vehicle = picked === undefined ? tracker.vehicle && vehicleChoice(tracker.vehicle) : picked;

  const goTo = (to: SetupStep) => void navigate({ search: (search) => ({ ...search, step: to }) });

  /** Opens the list at this tracker, without filters that could hide it. */
  const finish = () => {
    const number = shortNumber(tracker.number);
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
        <Button disabled={link.isPending} onClick={save}>
          {t('form.finish')}
        </Button>
      </>
    ),
  } satisfies Record<SetupStep, unknown>;

  return (
    <SetupFrame step={step} actions={actions[step]}>
      {step === 'app' && <SetupGuide id={tracker.id} />}
      {step === 'signal' && <FirstSignal tracker={tracker} onLater={finish} />}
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
              query={freeVehiclesQuery}
              onPick={setPicked}
            />
          </FieldGrid>
        </Panel>
      )}
    </SetupFrame>
  );
}
