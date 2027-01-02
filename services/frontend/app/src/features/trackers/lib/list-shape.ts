import type { ListShape } from '@/components/list/list-table';

/** The table and its skeleton both use it. The lines of the card are those of `TrackerCards`. */
export const LIST = {
  tableClass: 'min-w-200',
  columns: [
    { id: 'tracker', width: 'w-[20%]', bar: 136 },
    { id: 'phone', width: 'w-[18%]', bar: 66 },
    { id: 'vehicle', width: 'w-[20%]', bar: 80 },
    { id: 'status', width: 'w-[24%]', bar: 90 },
    { id: 'lastSignal', width: 'w-[18%]', bar: 76 },
  ],
  card: [
    { height: 'min-h-5', start: 140, end: 64 },
    { height: 'min-h-5.5', start: 84, end: 80 },
  ],
} as const satisfies ListShape;
