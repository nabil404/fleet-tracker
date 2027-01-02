import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type {
  DriverOfVehicle,
  FleetVehicle,
  Maintenance,
  Paper,
  VehicleDetails as Details,
} from '@tracker/types/vehicles';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { useAccess } from '@/features/auth';
import { SearchPicker } from '@/components/form/search-picker';
import { DetailsBox, DetailsPanel, LockNote } from '@/components/list/details-panel';
import { DetailsHeadSkeleton, DetailsSkeleton } from '@/components/list/details-skeleton';
import { HistoryList, type HistoryLine } from '@/components/list/history-list';
import { Tabs } from '@/components/list/tabs';
import { EmptyPanel, Facts, Line, Lines, type Fact } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { driversFor, personChoice, type Choice } from '@/lib/choices';
import { dateOf, expiryTone, paperText } from '@/lib/expiry';
import { problemText, showProblem } from '@/lib/fleet-problems';
import { formatAgo, formatDate, formatPlace, periodText } from '@/lib/format';
import { callLink } from '@/lib/phone-number';
import { showDone } from '@/lib/toast';
import { trackerNumber } from '@/lib/tracker-number';
import { toneText } from '@/lib/tone';
import { kmToService } from '../lib/attention';
import {
  maintenanceQuery,
  paperUrl,
  useReturnToService,
  useUpdateVehicle,
  vehicleDriversQuery,
  vehicleQuery,
} from '../queries';
import { MaintenanceForm } from './MaintenanceForm';
import { VehicleStatusLabel } from './VehicleStatusLabel';

const TABS = ['overview', 'papers', 'service', 'drivers'] as const;

/** `known` is the vehicle from the list, to show while the details load. */
export function VehicleDetails({
  id,
  known,
  onClose,
}: {
  id: string;
  known: FleetVehicle | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation(['vehicles', 'common']);
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview');
  const { data, error } = useQuery(vehicleQuery(id));
  const vehicle = data ?? known;
  return (
    <DetailsPanel
      label={t('details.label')}
      onClose={onClose}
      head={
        vehicle ? (
          <div className="min-w-0">
            <h2 className="data section-title wrap-anywhere">{vehicle.name}</h2>
            <p className="caption text-muted-foreground">
              {vehicle.model}
              {vehicle.model && vehicle.plate && ', '}
              {vehicle.plate && <span className="data">{vehicle.plate}</span>}
            </p>
            <VehicleStatusLabel status={vehicle.status} className="body mt-2" />
          </div>
        ) : (
          !error && <DetailsHeadSkeleton />
        )
      }
    >
      {vehicle ? (
        <>
          <Tabs
            small
            label={t('common:details.tabs')}
            tabs={TABS.map((name) => ({
              id: name,
              name: name === 'overview' ? t('common:details.overview') : t(`details.tabs.${name}`),
            }))}
            current={tab}
            onPick={setTab}
          />
          {tab === 'overview' && <Overview vehicle={vehicle} details={data} />}
          {tab === 'papers' && <Papers vehicle={vehicle} />}
          {tab === 'service' && <Service id={id} />}
          {tab === 'drivers' && <Drivers id={id} />}
        </>
      ) : error ? (
        <EmptyPanel text={problemText(error)} />
      ) : (
        <DetailsSkeleton />
      )}
    </DetailsPanel>
  );
}

function Overview({ vehicle, details }: { vehicle: FleetVehicle; details: Details | undefined }) {
  const { t } = useTranslation('vehicles');
  const { mayEdit, lockedTo } = useAccess();
  const depot = lockedTo(vehicle.depot?.id);
  const mayChange = mayEdit('fleet') && !depot;
  return (
    <>
      <DriverToday vehicle={vehicle} mayChange={mayChange} />
      <VehicleFacts vehicle={vehicle} details={details} mayChange={mayChange} />
      {mayChange && <Actions vehicle={vehicle} />}
      {depot && (
        <DetailsBox>
          <LockNote>{t('onlyIn', { depot })}</LockNote>
        </DetailsBox>
      )}
    </>
  );
}

/** Calls the driver, and picks the one for the day. Picking the night driver swaps the two. */
function DriverToday({ vehicle, mayChange }: { vehicle: FleetVehicle; mayChange: boolean }) {
  const { t } = useTranslation(['vehicles', 'common']);
  const { id, name, dayDriver, nightDriver, maintenance } = vehicle;
  const update = useUpdateVehicle(id);
  const { ownDepots } = useAccess();
  const toCall = dayDriver ?? nightDriver;

  const setDriver = (driver: Choice | null) =>
    update.mutate(
      {
        dayDriverId: driver?.id ?? null,
        ...(driver && driver.id === nightDriver?.id && { nightDriverId: dayDriver?.id ?? null }),
      },
      {
        onSuccess: () =>
          showDone(
            driver ? t('done.driver', { driver: driver.label, name }) : t('done.noDriver', { name }),
          ),
        onError: showProblem,
      },
    );

  if (!mayChange && !toCall) return null;
  return (
    <DetailsBox>
      {mayChange && (
        <SearchPicker
          label={t('details.driverToday')}
          value={dayDriver && personChoice(dayDriver)}
          none={t('details.noDriver')}
          canPickNone
          also={nightDriver ? [personChoice(nightDriver)] : []}
          disabled={!!maintenance || update.isPending}
          hint={maintenance && t('details.inMaintenance')}
          query={driversFor(id, ownDepots)}
          onPick={setDriver}
        />
      )}
      {toCall && (
        <Button asChild>
          <a href={callLink(toCall.phoneNumber)}>{t('common:call', { name: toCall.name })}</a>
        </Button>
      )}
    </DetailsBox>
  );
}

function VehicleFacts({
  vehicle,
  details,
  mayChange,
}: {
  vehicle: FleetVehicle;
  details: Details | undefined;
  mayChange: boolean;
}) {
  const { t } = useTranslation(['vehicles', 'common']);
  const now = useNow();
  const { status, lastPosition, maintenance, capacityTonnes, tracker, depot } = vehicle;
  const { dayDriver, nightDriver } = vehicle;
  const notAdded = t('common:notAdded');

  function service(): string {
    const left = kmToService(vehicle);
    if (maintenance) return t('details.service.inWorkshop');
    if (left === null) return t('details.service.unknown');
    return left < 0 ? t('details.service.overdue') : t('details.service.left', { km: left });
  }

  const facts: (Fact | false | null | undefined)[] = [
    maintenance && { name: t('details.reason'), value: maintenance.reason },
    maintenance && {
      name: t('details.expectedBack'),
      value: formatDate(dateOf(maintenance.expectedBackOn)),
    },
    // The others have it in the field above.
    !mayChange && { name: t('details.dayDriver'), value: dayDriver?.name ?? t('common:none') },
    nightDriver && { name: t('details.nightDriver'), value: nightDriver.name },
    {
      name: t('details.location'),
      value: lastPosition ? (
        <span className="data">{formatPlace(lastPosition)}</span>
      ) : (
        t('noLocation')
      ),
    },
    lastPosition && {
      name: t('details.updated'),
      value: formatAgo(new Date(lastPosition.at), now),
      tone: status === 'offline' ? 'danger' : undefined,
    },
    status === 'active' &&
      lastPosition && {
        name: t('details.speed'),
        value: (
          <span className="data">
            {t('speed', { speed: Math.round(lastPosition.speedKmh) })}
          </span>
        ),
      },
    (status === 'idle' || status === 'parked') &&
      !!details?.lastMovedAt && {
        name: t('details.standingSince'),
        value: formatAgo(new Date(details.lastMovedAt), now),
      },
    details && {
      name: t('details.distance'),
      value: (
        <span className="data">
          {t('details.km', { km: Math.round(details.distanceTodayKm) })}
        </span>
      ),
    },
    { name: t('details.nextService'), value: service() },
    {
      name: t('details.capacity'),
      value: capacityTonnes === null ? notAdded : t('details.tonnes', { tonnes: capacityTonnes }),
    },
    {
      name: t('details.tracker'),
      value: tracker ? <span className="data">{trackerNumber(tracker)}</span> : t('common:none'),
      tone: tracker ? undefined : 'accent',
    },
    { name: t('details.depot'), value: depot?.name ?? notAdded },
  ];
  return <Facts facts={facts.filter((fact) => !!fact)} />;
}

function Actions({ vehicle }: { vehicle: FleetVehicle }) {
  const { t } = useTranslation('vehicles');
  const { id, name, tracker, maintenance } = vehicle;
  const [sending, setSending] = useState(false);
  const back = useReturnToService(id);
  return (
    <DetailsBox>
      {!tracker && (
        <Button asChild>
          <Link to="/trackers/new" search={{ vehicle: id }}>
            {t('details.setUpTracker')}
          </Link>
        </Button>
      )}
      <Button variant="secondary" asChild>
        <Link to="/vehicles/$vehicleId/edit" params={{ vehicleId: id }} search={true}>
          {t('edit')}
        </Link>
      </Button>
      {maintenance ? (
        <Button
          variant="secondary"
          busy={back.isPending}
          onClick={() =>
            back.mutate(undefined, {
              onSuccess: () => showDone(t('done.returned', { name })),
              onError: showProblem,
            })
          }
        >
          {t('details.return')}
        </Button>
      ) : (
        <>
          <Button variant="secondary" aria-expanded={sending} onClick={() => setSending(!sending)}>
            {t('maintenance.open')}
          </Button>
          {sending && <MaintenanceForm id={id} name={name} onDone={() => setSending(false)} />}
        </>
      )}
    </DetailsBox>
  );
}

const paperTone = (status: Paper['status']) =>
  toneText[status === 'valid' ? 'success' : (expiryTone(status) ?? 'warning')];

function Papers({ vehicle: { id, papers } }: { vehicle: FleetVehicle }) {
  const { t } = useTranslation('vehicles');
  return (
    <Lines>
      {papers.map((paper) => {
        const name = t(`papers.${paper.kind}`);
        return (
          <Line key={paper.kind}>
            <div className="min-w-0">
              <p className="row-title">{name}</p>
              <p className="caption text-muted-foreground">
                {t(paper.hasFile ? 'details.hasFile' : 'details.noFile')}
                {paper.hasFile && (
                  <>
                    {' · '}
                    <a
                      className="text-link"
                      href={paperUrl(id, paper.kind)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={t('details.viewPaper', { paper: name })}
                    >
                      {t('details.view')}
                    </a>
                  </>
                )}
              </p>
            </div>
            <span className={cn('shrink-0 text-right', paperTone(paper.status))}>
              {paperText(paper)}
            </span>
          </Line>
        );
      })}
    </Lines>
  );
}

function Service({ id }: { id: string }) {
  const { t } = useTranslation('vehicles');
  const line = ({ id: key, reason, expectedBackOn, from, until }: Maintenance): HistoryLine => ({
    key,
    title: reason,
    note: until ? undefined : t('history.back', { date: formatDate(dateOf(expectedBackOn)) }),
    end: periodText(from, until),
  });
  return <HistoryList query={maintenanceQuery(id)} empty={t('history.noService')} line={line} />;
}

function Drivers({ id }: { id: string }) {
  const { t } = useTranslation(['vehicles', 'common']);
  const line = ({ driver, shift, from, until }: DriverOfVehicle): HistoryLine => ({
    key: `${driver.id} ${from}`,
    title: driver.name,
    note: t(`common:shift.${shift}`),
    end: periodText(from, until),
  });
  return <HistoryList query={vehicleDriversQuery(id)} empty={t('history.noDrivers')} line={line} />;
}
