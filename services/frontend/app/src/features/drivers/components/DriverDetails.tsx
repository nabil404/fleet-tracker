import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Driver, DriverAway, DriverVehicle } from '@tracker/types/drivers';
import { useTranslation } from 'react-i18next';
import { DriverPhoto } from '@/components/driver-photo';
import { SelectField } from '@/components/form/select-field';
import { DetailsBox, DetailsPanel } from '@/components/list/details-panel';
import { HistoryList, type HistoryLine } from '@/components/list/history-list';
import { Tabs } from '@/components/list/tabs';
import { EmptyPanel, Facts } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { NativeSelectOption } from '@/components/ui/native-select';
import { expiryTone, licenseText } from '@/lib/expiry';
import { problemText, showProblem } from '@/lib/fleet-problems';
import { periodText } from '@/lib/format';
import { callLink } from '@/lib/phone-number';
import { showDone } from '@/lib/toast';
import { driverQuery, driverVehiclesQuery, useUpdateDriver } from '../queries';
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
  const [tab, setTab] = useState<'overview' | 'vehicles'>('overview');
  const { data: driver, error } = useQuery({ ...driverQuery(id), placeholderData: known });
  return (
    <DetailsPanel
      label={t('details.label')}
      onClose={onClose}
      head={
        driver && (
          <div className="flex min-w-0 items-start gap-3">
            <DriverPhoto url={driver.photoUrl} className="size-12" />
            <div className="min-w-0">
              <h2 className="section-title wrap-anywhere">{driver.name}</h2>
              <p className="caption text-muted-foreground">{driver.depot.name}</p>
              <DutyLabel duty={driver.duty} className="body mt-2" />
            </div>
          </div>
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
              { id: 'vehicles', name: t('details.vehicles') },
            ]}
            current={tab}
            onPick={setTab}
          />
          {tab === 'overview' ? <Overview driver={driver} /> : <Vehicles id={id} />}
        </>
      ) : (
        <EmptyPanel text={error ? problemText(error) : t('common:loading')} />
      )}
    </DetailsPanel>
  );
}

const AVAILABLE = '';

function Overview({ driver }: { driver: Driver }) {
  const { t } = useTranslation(['drivers', 'common']);
  const { id, name, phoneNumber, duty, assignment, license, emergencyContact } = driver;
  const update = useUpdateDriver(id);
  const away: DriverAway | null = duty === 'onLeave' || duty === 'absent' ? duty : null;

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
      <DetailsBox>
        <Button asChild>
          <a href={callLink(phoneNumber)}>{t('common:call', { name: phoneNumber })}</a>
        </Button>
        <SelectField
          label={t('details.dutyToday')}
          value={away ?? AVAILABLE}
          disabled={update.isPending}
          onChange={({ target }) => setAway((target.value || null) as DriverAway | null)}
        >
          <NativeSelectOption value={AVAILABLE}>{t('details.available')}</NativeSelectOption>
          <NativeSelectOption value="onLeave">{t('duty.onLeave')}</NativeSelectOption>
          <NativeSelectOption value="absent">{t('duty.absent')}</NativeSelectOption>
        </SelectField>
        {assignment && (
          <Button variant="secondary" asChild>
            <Link to="/vehicles" search={{ vehicle: assignment.vehicle.id }}>
              {t('details.openVehicle', { vehicle: assignment.vehicle.name })}
            </Link>
          </Button>
        )}
        <Button variant="secondary" asChild>
          <Link to="/drivers/$driverId/edit" params={{ driverId: id }} search={true}>
            {t('edit')}
          </Link>
        </Button>
      </DetailsBox>
      <Facts
        facts={[
          { name: t('details.phone'), value: phoneNumber },
          {
            name: t('details.emergencyContact'),
            value: emergencyContact ?? t('common:notAdded'),
          },
          { name: t('details.license'), value: t(`license.${license.type}`) },
          { name: t('details.licenseNumber'), value: license.number },
          {
            name: t('details.licenseStatus'),
            value: licenseText(license),
            tone: expiryTone(license.status),
          },
          {
            name: t('details.vehicleToday'),
            value: assignment
              ? t('vehicleLine', {
                  vehicle: assignment.vehicle.name,
                  shift: t(`shifts.${assignment.shift}`),
                })
              : t('common:none'),
          },
        ]}
      />
    </>
  );
}

function Vehicles({ id }: { id: string }) {
  const { t } = useTranslation(['drivers', 'common']);
  const line = ({ vehicle, shift, from, until }: DriverVehicle): HistoryLine => ({
    key: from,
    title: vehicle.name,
    note: t(`common:shift.${shift}`),
    end: periodText(from, until),
  });
  return <HistoryList query={driverVehiclesQuery(id)} empty={t('history.empty')} line={line} />;
}
