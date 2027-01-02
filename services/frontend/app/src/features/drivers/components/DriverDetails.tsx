import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Driver, DriverAway, DriverVehicle } from '@tracker/types/drivers';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { DriverPhoto } from '@/components/driver-photo';
import { SelectField } from '@/components/form/select-field';
import { DetailsBox, DetailsPanel, LockNote } from '@/components/list/details-panel';
import { DetailsHeadSkeleton, DetailsSkeleton } from '@/components/list/details-skeleton';
import { drivenLine } from '@/components/list/driven-line';
import { HistoryList } from '@/components/list/history-list';
import { Tabs } from '@/components/list/tabs';
import { TripBox } from '@/components/list/trip-box';
import { TripList } from '@/components/list/trip-list';
import { EmptyPanel, Facts } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/auth';
import { useNow } from '@/hooks/use-now';
import { expiryTone, licenseText } from '@/lib/expiry';
import { problemText, showProblem } from '@/lib/fleet-problems';
import { callLink } from '@/lib/phone-number';
import { showDone } from '@/lib/toast';
import { toneText } from '@/lib/tone';
import { timeText } from '@/lib/trip-text';
import { driverQuery, driverTripsQuery, driverVehiclesQuery, useUpdateDriver } from '../queries';
import { DutyLabel } from './DutyLabel';

/** `known` is the driver from the list, to show while the details load. */
export function DriverDetails({
  id,
  known,
  onClose,
}: {
  id: string;
  known: Driver | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation(['drivers', 'common']);
  const [tab, setTab] = useState<'overview' | 'trips' | 'vehicles'>('overview');
  const { data: driver, error } = useQuery({ ...driverQuery(id), placeholderData: known });
  return (
    <DetailsPanel
      label={t('details.label')}
      onClose={onClose}
      head={
        driver ? (
          <div className="flex min-w-0 items-start gap-3">
            <DriverPhoto url={driver.photoUrl} className="size-12" />
            <div className="min-w-0">
              <h2 className="section-title wrap-anywhere">{driver.name}</h2>
              <p className="caption text-muted-foreground">{driver.depot.name}</p>
              <DutyLabel duty={driver.duty} className="body mt-2" />
            </div>
          </div>
        ) : (
          !error && <DetailsHeadSkeleton />
        )
      }
    >
      {driver ? (
        <>
          <Tabs
            small
            label={t('common:details.tabs')}
            tabs={[
              { id: 'overview', name: t('common:details.overview') },
              { id: 'trips', name: t('common:trip.tab') },
              { id: 'vehicles', name: t('details.vehicles') },
            ]}
            current={tab}
            onPick={setTab}
          />
          {tab === 'overview' && <Overview driver={driver} />}
          {tab === 'trips' && (
            <TripList query={driverTripsQuery(id)} who={({ vehicle }) => vehicle.name} />
          )}
          {tab === 'vehicles' && <Vehicles id={id} />}
        </>
      ) : error ? (
        <EmptyPanel text={problemText(error)} />
      ) : (
        <DetailsSkeleton />
      )}
    </DetailsPanel>
  );
}

const AVAILABLE = '';

function Overview({ driver }: { driver: Driver }) {
  const { t } = useTranslation(['drivers', 'common']);
  const { id, name, phoneNumber, duty, trip, license, emergencyContact } = driver;
  const now = useNow();
  const { mayEdit, lockedTo, mayPlanTrips } = useAccess();
  const depot = lockedTo(driver.depot.id);
  const mayChange = mayEdit('fleet') && !depot;
  const update = useUpdateDriver(id);
  const away: DriverAway | null = duty === 'onLeave' || duty === 'absent' ? duty : null;
  const tripToday = away && driver.nextTripToday;

  const setAway = (next: DriverAway | null) =>
    update.mutate(
      { away: next },
      {
        onSuccess: () => showDone(t(`done.${next ?? 'available'}`, { name })),
        onError: showProblem,
      },
    );

  return (
    <>
      <TripBox
        trip={trip}
        who={trip?.vehicle.name}
        canPlan={mayPlanTrips(driver.depot.id) && !away && license.status !== 'expired'}
      >
        <Button asChild>
          <a href={callLink(phoneNumber)}>{t('common:call', { name: phoneNumber })}</a>
        </Button>
      </TripBox>
      {(mayChange || depot || tripToday) && (
        <DetailsBox>
          {mayChange && (
            <SelectField
              label={t('details.dutyToday')}
              value={away ?? AVAILABLE}
              disabled={update.isPending}
              options={[
                { id: AVAILABLE, label: t('details.available') },
                { id: 'onLeave', label: t('duty.onLeave') },
                { id: 'absent', label: t('duty.absent') },
              ]}
              onPick={(next) => setAway(next || null)}
            />
          )}
          {tripToday && (
            <p className={cn('caption', toneText.warning)}>
              {t('details.awayNote', { time: timeText(tripToday, now) })}
            </p>
          )}
          {mayChange && (
            <Button variant="secondary" asChild>
              <Link to="/drivers/$driverId/edit" params={{ driverId: id }} search={true}>
                {t('edit')}
              </Link>
            </Button>
          )}
          {depot && <LockNote>{t('onlyIn', { depot })}</LockNote>}
        </DetailsBox>
      )}
      <Facts
        facts={[
          { name: t('details.phone'), value: phoneNumber },
          {
            name: t('details.emergencyContact'),
            value: emergencyContact ?? t('common:notAdded'),
          },
          { name: t('details.license'), value: t(`license.${license.type}`) },
          { name: t('details.licenseNumber'), value: <span className="data">{license.number}</span> },
          {
            name: t('details.licenseStatus'),
            value: licenseText(license),
            tone: expiryTone(license.status),
          },
          {
            name: t('details.usualVehicle'),
            value: driver.usualVehicle ? (
              <span className="data">{driver.usualVehicle.name}</span>
            ) : (
              t('common:none')
            ),
          },
        ]}
      />
    </>
  );
}

function Vehicles({ id }: { id: string }) {
  const { t } = useTranslation('drivers');
  const now = useNow();
  const line = ({ vehicle, ...trip }: DriverVehicle) =>
    drivenLine(trip, <span className="data">{vehicle.name}</span>, now);
  return <HistoryList query={driverVehiclesQuery(id)} empty={t('history.empty')} line={line} />;
}
