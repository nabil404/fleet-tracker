import type { ListShape } from '@/components/list/list-table';

/** The table and its skeleton both use it. The lines of the card are those of `DepotCards`. */
export const LIST = {
  tableClass: 'min-w-130',
  columns: [
    { id: 'depot', width: 'w-[26%]', bar: 90 },
    { id: 'address', width: 'w-[46%]', bar: 150 },
    { id: 'location', width: 'w-[28%]', bar: 130 },
  ],
  card: [
    { height: 'min-h-5', start: 90 },
    { height: 'min-h-5.5', start: 150 },
  ],
} as const satisfies ListShape;
