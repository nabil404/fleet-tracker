import type { FleetVehicle } from '@tracker/types/vehicles';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { CallLink } from '@/components/list/call-link';
import { ListTable } from '@/components/list/list-table';
import { Card, Cards, OpenButton, PickRow, type RowsProps } from '@/components/list/rows';
import { TableCell } from '@/components/ui/table';
import { useNow } from '@/hooks/use-now';
import { dateOf } from '@/lib/expiry';
import { formatAgo, formatDate, formatPlace } from '@/lib/format';
import { toneText } from '@/lib/tone';
import { departureText } from '@/lib/trip-text';
import { attentionOf } from '../lib/attention';
import { LIST } from '../lib/list-shape';
import { VehicleStatusLabel } from './VehicleStatusLabel';

const missing = 'text-muted-foreground';

function ShowVehicle({
  vehicle,
  className,
  onOpen,
}: {
  vehicle: FleetVehicle;
  className?: string;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('vehicles');
  return (
    <OpenButton
      className={cn('data', className ?? 'ui-label')}
      aria-label={t('open', { name: vehicle.name })}
      onClick={() => onOpen(vehicle.id)}
    >
      {vehicle.name}
    </OpenButton>
  );
}

/** Where it is going, or when its next trip leaves. On a phone also who drives it now. */
function TripText({ vehicle: { trip }, long = false }: { vehicle: FleetVehicle; long?: boolean }) {
  const { t } = useTranslation(['vehicles', 'common']);
  const now = useNow();
  function text(): string {
    if (!trip) return t('common:trip.none');
    if (trip.stage === 'scheduled') return departureText(trip.departsAt, now, long ? 'next' : 'when');
    return long && trip.driver
      ? t('tripToWith', { place: trip.to, driver: trip.driver.name })
      : t('tripTo', { place: trip.to });
  }
  return (
    <span className={cn('block truncate', !trip && missing)} title={text()}>
      {text()}
    </span>
  );
}

function Attention({ vehicle, className }: { vehicle: FleetVehicle; className?: string }) {
  const attention = attentionOf(vehicle);
  return attention && (
    <span className={cn(className, toneText[attention.tone])}>{attention.text}</span>
  );
}

export function VehicleTable({ rows, openId, onOpen }: RowsProps<FleetVehicle>) {
  const { t } = useTranslation(['vehicles', 'common']);
  const now = useNow();
  return (
    <ListTable shape={LIST} heading={(id) => t(`columns.${id}`)}>
      {rows.map((vehicle) => {
        const { id, plate, type, status, lastPosition } = vehicle;
        return (
          <PickRow key={id} open={id === openId}>
            <TableCell role="rowheader">
              <ShowVehicle vehicle={vehicle} onOpen={onOpen} />
            </TableCell>
            <TableCell className={cn(plate ? 'data' : missing)}>
              {plate ?? t('common:notAdded')}
            </TableCell>
            <TableCell className={cn(!type && missing)}>
              {type ? t(`types.${type}`) : t('common:notAdded')}
            </TableCell>
            <TableCell>
              <VehicleStatusLabel status={status} />
            </TableCell>
            <TableCell className={cn(lastPosition ? 'data' : missing)}>
              {lastPosition ? formatPlace(lastPosition) : t('noLocation')}
            </TableCell>
            <TableCell
              className={cn(
                '@max-[921px]:hidden',
                status === 'offline' ? toneText.danger : missing,
              )}
            >
              {lastPosition && formatAgo(new Date(lastPosition.at), now)}
            </TableCell>
            <TableCell>
              <TripText vehicle={vehicle} />
            </TableCell>
            <TableCell>
              <Attention vehicle={vehicle} />
            </TableCell>
          </PickRow>
        );
      })}
    </ListTable>
  );
}

export function VehicleCards({ rows, onOpen }: Pick<RowsProps<FleetVehicle>, 'rows' | 'onOpen'>) {
  const { t } = useTranslation(['vehicles', 'common']);
  const now = useNow();

  /** What there is to know beside the status, such as the speed. */
  function noteOf({ status, lastPosition, maintenance }: FleetVehicle): string | undefined {
    if (maintenance) return t('back', { date: formatDate(dateOf(maintenance.expectedBackOn)) });
    if (!lastPosition) return undefined;
    if (status === 'active') return t('speed', { speed: Math.round(lastPosition.speedKmh) });
    return formatAgo(new Date(lastPosition.at), now);
  }

  return (
    <Cards>
      {rows.map((vehicle) => {
        const { id, plate, type, status, trip } = vehicle;
        const driver = trip?.stage === 'onTheRoad' ? trip.driver : null;
        return (
          <Card key={id}>
            <div>
              <ShowVehicle vehicle={vehicle} className="row-title" onOpen={onOpen} />
              <VehicleStatusLabel status={status} className="body" />
            </div>
            <div className="caption text-muted-foreground">
              <span>
                {type && t(`types.${type}`)}
                {type && plate && ', '}
                {plate && <span className="data">{plate}</span>}
                {!type && !plate && t('common:notAdded')}
              </span>
              <span>{noteOf(vehicle)}</span>
            </div>
            <div className="body">
              <TripText vehicle={vehicle} long />
              {driver && (
                <CallLink
                  name={driver.name}
                  phoneNumber={driver.phoneNumber}
                  className="ui-label inline-flex min-h-11 items-center"
                >
                  {t('common:call', { name: driver.phoneNumber })}
                </CallLink>
              )}
            </div>
            <Attention vehicle={vehicle} className="caption" />
          </Card>
        );
      })}
    </Cards>
  );
}
