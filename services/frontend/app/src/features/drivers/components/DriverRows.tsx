import type { Driver } from '@tracker/types/drivers';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { DriverPhoto } from '@/components/driver-photo';
import { CallLink } from '@/components/list/call-link';
import { Card, Cards, OpenButton, PickRow, type RowsProps } from '@/components/list/rows';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { expiryTone, licenseText } from '@/lib/expiry';
import { toneText } from '@/lib/tone';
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

export function DriverTable({ rows, openId, onOpen }: RowsProps<Driver>) {
  const { t } = useTranslation(['drivers', 'common']);
  return (
    <div className="@container hidden overflow-hidden wide:block">
      <Table className="min-w-240 @max-[921px]:min-w-216">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[17.5%]">{t('columns.driver')}</TableHead>
            <TableHead className="w-[12%]">{t('columns.depot')}</TableHead>
            <TableHead className="w-[12.5%]">{t('columns.phone')}</TableHead>
            <TableHead className="w-[11.5%]">{t('columns.duty')}</TableHead>
            <TableHead className="w-[12%]">{t('columns.vehicle')}</TableHead>
            <TableHead className="w-[8%]">{t('columns.shift')}</TableHead>
            <TableHead className="w-[10%] @max-[921px]:hidden">{t('columns.license')}</TableHead>
            <TableHead className="w-[16.5%]">{t('columns.licenseStatus')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((driver) => {
            const { id, name, depot, phoneNumber, duty, assignment, license } = driver;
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
                <TableCell className={assignment ? 'data' : 'text-muted-foreground'}>
                  {assignment?.vehicle.name ?? t('common:none')}
                </TableCell>
                <TableCell>{assignment && t(`common:shift.${assignment.shift}`)}</TableCell>
                <TableCell className="@max-[921px]:hidden">
                  {t(`license.${license.type}`)}
                </TableCell>
                <TableCell className={cn(tone && toneText[tone])}>{licenseText(license)}</TableCell>
              </PickRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export function DriverCards({ rows, onOpen }: Pick<RowsProps<Driver>, 'rows' | 'onOpen'>) {
  const { t } = useTranslation(['drivers', 'common']);
  return (
    <Cards>
      {rows.map((driver) => {
        const { id, name, phoneNumber, duty, assignment, license } = driver;
        const tone = expiryTone(license.status);
        return (
          <Card key={id}>
            <div>
              <CardName driver={driver} onOpen={onOpen} />
              <DutyLabel duty={duty} className="body" />
            </div>
            <div>
              <span className="caption text-muted-foreground">
                {assignment
                  ? t('vehicleLine', {
                      vehicle: assignment.vehicle.name,
                      shift: t(`shifts.${assignment.shift}`),
                    })
                  : t('noVehicle')}
              </span>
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
