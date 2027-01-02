import type { Driver } from '@tracker/types/drivers';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { DriverPhoto } from '@/components/driver-photo';
import { CallLink } from '@/components/list/call-link';
import { ListTable } from '@/components/list/list-table';
import { Card, Cards, OpenButton, PickRow, type RowsProps } from '@/components/list/rows';
import { TableCell } from '@/components/ui/table';
import { useNow } from '@/hooks/use-now';
import { expiryTone, licenseText } from '@/lib/expiry';
import { toneText } from '@/lib/tone';
import { shortDepartureText } from '@/lib/trip-text';
import { LIST } from '../lib/list-shape';
import { DutyLabel } from './DutyLabel';

type OpenDriver = { driver: Driver; onOpen: (id: string) => void };

function useOpenProps({ driver, onOpen }: OpenDriver) {
  const { t } = useTranslation('drivers');
  return {
    'aria-label': t('open', { name: driver.name }),
    onClick: () => onOpen(driver.id),
    children: driver.name,
  };
}

function RowName(props: OpenDriver) {
  return (
    <div className="flex items-center gap-2">
      <DriverPhoto url={props.driver.photoUrl} />
      <OpenButton {...useOpenProps(props)} />
    </div>
  );
}

function CardName(props: OpenDriver) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <DriverPhoto url={props.driver.photoUrl} className="size-8" />
      <OpenButton className="row-title" {...useOpenProps(props)} />
    </div>
  );
}

/** The vehicle, with where it is going or when the next trip leaves. */
function TripText({ driver: { trip }, className }: { driver: Driver; className?: string }) {
  const { t } = useTranslation(['drivers', 'common']);
  const now = useNow();
  function text(): string {
    if (!trip) return t('common:trip.none');
    const vehicle = trip.vehicle.name;
    return trip.stage === 'onTheRoad'
      ? t('tripTo', { vehicle, place: trip.to })
      : t('tripAt', { vehicle, when: shortDepartureText(trip.departsAt, now) });
  }
  return (
    <span
      className={cn('block truncate', className ?? (!trip && 'text-muted-foreground'))}
      title={text()}
    >
      {text()}
    </span>
  );
}

export function DriverTable({ rows, openId, onOpen }: RowsProps<Driver>) {
  const { t } = useTranslation(['drivers', 'common']);
  return (
    <ListTable shape={LIST} heading={(id) => t(`columns.${id}`)}>
      {rows.map((driver) => {
        const { id, name, depot, phoneNumber, duty, license } = driver;
        const tone = expiryTone(license.status);
        return (
          <PickRow key={id} open={id === openId}>
            <TableCell role="rowheader">
              <RowName driver={driver} onOpen={onOpen} />
            </TableCell>
            <TableCell>{depot.name}</TableCell>
            <TableCell>
              <CallLink name={name} phoneNumber={phoneNumber} className="font-normal" />
            </TableCell>
            <TableCell>
              <DutyLabel duty={duty} />
            </TableCell>
            <TableCell>
              <TripText driver={driver} />
            </TableCell>
            <TableCell className="@max-[921px]:hidden">
              {t(`license.${license.type}`)}
            </TableCell>
            <TableCell className={cn(tone && toneText[tone])}>{licenseText(license)}</TableCell>
          </PickRow>
        );
      })}
    </ListTable>
  );
}

export function DriverCards({ rows, onOpen }: Pick<RowsProps<Driver>, 'rows' | 'onOpen'>) {
  const { t } = useTranslation(['drivers', 'common']);
  return (
    <Cards>
      {rows.map((driver) => {
        const { id, name, phoneNumber, duty, license } = driver;
        const tone = expiryTone(license.status);
        return (
          <Card key={id}>
            <div>
              <CardName driver={driver} onOpen={onOpen} />
              <DutyLabel duty={duty} className="body" />
            </div>
            <div>
              <TripText driver={driver} className="caption text-muted-foreground" />
              <CallLink
                name={name}
                phoneNumber={phoneNumber}
                className="ui-label inline-flex min-h-11 items-center"
              >
                {t('common:call', { name: phoneNumber })}
              </CallLink>
            </div>
            {tone && (
              <p className={cn('caption', toneText[tone])}>
                {t('license.warning', { text: licenseText(license).toLowerCase() })}
              </p>
            )}
          </Card>
        );
      })}
    </Cards>
  );
}
