import type { DepotDetails } from '@tracker/types/depots';
import { useTranslation } from 'react-i18next';
import { ListTable } from '@/components/list/list-table';
import { Card, Cards, OpenButton, PickRow, type RowsProps } from '@/components/list/rows';
import { TableCell } from '@/components/ui/table';
import { formatPlace } from '@/lib/format';
import { LIST } from '../lib/list-shape';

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
    <ListTable shape={LIST} heading={(id) => t(`columns.${id}`)}>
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
    </ListTable>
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
