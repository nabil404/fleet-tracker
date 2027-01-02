import type { ListShape } from '@/components/list/list-table';

/** The table and its skeleton both use it. The lines of the card are those of `VehicleCards`. */
export const LIST = {
  tableClass: 'min-w-240 @max-[921px]:min-w-216',
  columns: [
    { id: 'vehicle', width: 'w-[11%]', bar: 78 },
    { id: 'plate', width: 'w-[11%]', bar: 86 },
    { id: 'type', width: 'w-[10.5%]', bar: 66 },
    { id: 'status', width: 'w-[12.5%]', bar: 76 },
    { id: 'location', width: 'w-[16%]', bar: 130 },
    { id: 'updated', width: 'w-[9.5%]', bar: 70, extra: true },
    { id: 'driver', width: 'w-[14%]', bar: 96, photo: 'size-6' },
    { id: 'attention', width: 'w-[15.5%]', bar: 116 },
  ],
  card: [
    { height: 'min-h-5.5', start: 90, end: 64 },
    { height: 'min-h-4.5', start: 150, end: 56 },
    { height: 'min-h-11', start: 104, end: 96, photo: 'size-6' },
  ],
} as const satisfies ListShape;
