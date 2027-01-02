import type { ListShape } from '@/components/list/list-table';

/** The table and its skeleton both use it. The lines of the card are those of `DriverCards`. */
export const LIST = {
  tableClass: 'min-w-240 @max-[921px]:min-w-216',
  columns: [
    { id: 'driver', width: 'w-[17.5%]', bar: 110, photo: 'size-6' },
    { id: 'depot', width: 'w-[12%]', bar: 84 },
    { id: 'phone', width: 'w-[12.5%]', bar: 80 },
    { id: 'duty', width: 'w-[11.5%]', bar: 70 },
    { id: 'vehicle', width: 'w-[12%]', bar: 78 },
    { id: 'shift', width: 'w-[8%]', bar: 34 },
    { id: 'license', width: 'w-[10%]', bar: 56, extra: true },
    { id: 'licenseStatus', width: 'w-[16.5%]', bar: 120 },
  ],
  card: [
    { height: 'min-h-8', start: 120, end: 64, photo: 'size-8' },
    { height: 'min-h-11', start: 150, end: 96 },
  ],
} as const satisfies ListShape;
