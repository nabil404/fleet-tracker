import type { ListShape } from '@/components/list/list-table';

/** The table and its skeleton both use it. The lines of the card are those of `UserCards`. */
export const LIST = {
  tableClass: 'min-w-240 @max-[921px]:min-w-200',
  columns: [
    { id: 'user', width: 'w-[18%]', bar: 110, photo: 'size-7' },
    { id: 'email', width: 'w-[24%]', bar: 190 },
    { id: 'role', width: 'w-[18%]', bar: 140 },
    { id: 'depot', width: 'w-[14%]', bar: 84 },
    { id: 'status', width: 'w-[13%]', bar: 62 },
    { id: 'lastActive', width: 'w-[13%]', bar: 76, extra: true },
  ],
  card: [
    { height: 'min-h-10', start: 130, end: 62, photo: 'size-9' },
    { height: 'min-h-4.5', start: 190, end: 64 },
  ],
} as const satisfies ListShape;
