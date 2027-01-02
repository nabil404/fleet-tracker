/** Always in the same order, so that rows look like words and never jump. */
const LENGTHS = [1, 0.8, 0.92, 0.7, 0.86];

/** The width of a bar in a skeleton. `longest` is in pixels, and `place` counts rows and columns. */
export const barLength = (longest: number, place: number): number =>
  Math.round(longest * LENGTHS[place % LENGTHS.length]);
