import type { DepotDetails } from '@tracker/types/depots';
import { useTranslation } from 'react-i18next';
import { Card, Cards, OpenButton, PickRow, type RowsProps } from '@/components/list/rows';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatPlace } from '@/lib/format';

type Props = Pick<RowsProps<DepotDetails>, 'rows' | 'openId' | 'onOpen'>;

function ShowDepot({ depot, onOpen }: { depot: DepotDetails; onOpen: Props['onOpen'] }) {
  const { t } = useTranslation('depots');
  return (
    <OpenButton aria-label={t('show', { name: depot.name })} onClick={() => onOpen(depot.id)}>
      {depot.name}
    </OpenButton>
  );
}

export function DepotTable({ rows, openId, onOpen }: Props) {
  const { t } = useTranslation('depots');
  return (
    <div className="hidden overflow-hidden wide:block">
      <Table className="min-w-130">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[26%]">{t('columns.depot')}</TableHead>
            <TableHead className="w-[46%]">{t('columns.address')}</TableHead>
            <TableHead className="w-[28%]">{t('columns.location')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((depot) => (
            <PickRow key={depot.id} open={depot.id === openId}>
              <TableCell role="rowheader">
                <ShowDepot depot={depot} onOpen={onOpen} />
              </TableCell>
              <TableCell>{depot.address}</TableCell>
              <TableCell className="data text-muted-foreground">
                {formatPlace(depot.location)}
              </TableCell>
            </PickRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function DepotCards({ rows, onOpen }: Omit<Props, 'openId'>) {
  return (
    <Cards>
      {rows.map((depot) => (
        <Card key={depot.id}>
          <div>
            <ShowDepot depot={depot} onOpen={onOpen} />
          </div>
          <p className="body wrap-anywhere text-muted-foreground">{depot.address}</p>
        </Card>
      ))}
    </Cards>
  );
}
