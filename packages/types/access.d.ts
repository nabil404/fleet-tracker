import type { CompanyRole } from './company';

/** `fleet` is the vehicles, drivers and trackers. */
export type Area = 'fleet' | 'depots' | 'reports';

/**
 * Which roles may see and change each area. The API enforces it and the pages follow it.
 * A person's own depot can limit their changes further.
 */
export const ACCESS: Readonly<
  Record<
    Area,
    {
      readonly view: readonly CompanyRole[];
      readonly edit: readonly CompanyRole[];
    }
  >
>;

export const mayView: (role: CompanyRole, area: Area) => boolean;
export const mayEdit: (role: CompanyRole, area: Area) => boolean;
