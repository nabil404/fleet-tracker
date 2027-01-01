import type { Tracker } from '@tracker/types/trackers';

/** The whole number, or its last 4 digits for a person who may not know the rest. */
export const trackerNumber = ({ number, numberEnd }: Pick<Tracker, 'number' | 'numberEnd'>) =>
  number ?? `•••• ${numberEnd}`;
