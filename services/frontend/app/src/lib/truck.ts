import './truck.css';

/** A 44 by 44 truck from above, facing north. Give each path the class `truck-<its name>`. */
export const TRUCK = {
  // The cab, the mirrors and the cargo box. Draw all three clockwise, or they cut holes in each
  // other where they overlap.
  body: `
    M-8.5 -5 V-15 Q-8.5 -20 -4 -20 H4 Q8.5 -20 8.5 -15 V-5 Z
    M-10.2 -14 H10.2 a1.3 1.3 0 0 1 1.3 1.3 v1.9 a1.3 1.3 0 0 1 -1.3 1.3
    H-10.2 a1.3 1.3 0 0 1 -1.3 -1.3 v-1.9 a1.3 1.3 0 0 1 1.3 -1.3 Z
    M-8.5 -7 H8.5 a2.5 2.5 0 0 1 2.5 2.5 V17.5 a2.5 2.5 0 0 1 -2.5 2.5
    H-8.5 a2.5 2.5 0 0 1 -2.5 -2.5 V-4.5 a2.5 2.5 0 0 1 2.5 -2.5 Z`,
  windscreen: 'M-6.8 -9.5 L-5.8 -15 Q0 -17.6 5.8 -15 L6.8 -9.5 Z',
  ribs: 'M-9.3 -6 H9.3 M-5.5 2.5 H5.5 M-5.5 8 H5.5 M-5.5 13.5 H5.5',
};
