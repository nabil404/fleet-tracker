import type { Depot } from '@tracker/types/depots';
import type { Driver, LicenseType } from '@tracker/types/drivers';
import { z } from 'zod';
import i18n from '@/i18n';
import type { resources } from '@/i18n/resources';
import { depotChoice, vehicleChoice, type Choice } from '@/lib/choices';
import { optionalPhoneSchema, phoneNumberSchema } from '@/lib/phone-number';

type ProblemKey = keyof (typeof resources)['en']['drivers']['problems'];
const problem = (key: ProblemKey) => ({ error: () => i18n.t(`drivers:problems.${key}`) });

export const LICENSE_TYPES = ['light', 'medium', 'heavy'] as const satisfies LicenseType[];

export const driverForm = z.object({
  name: z.string().trim().min(1, problem('name')),
  phoneNumber: phoneNumberSchema,
  emergencyContact: optionalPhoneSchema,
  depot: z.custom<Choice | null>().refine((depot) => !!depot, problem('depot')),
  licenseType: z.enum(['', ...LICENSE_TYPES]).refine((type) => type !== '', problem('licenseType')),
  licenseNumber: z.string().trim().min(1, problem('licenseNumber')),
  licenseExpiresOn: z.string().min(1, problem('expiry')),
  dayVehicle: z.custom<Choice | null>(),
  /** A new photo, or `remove` for the one there is. */
  photo: z.custom<File | 'remove' | null>(),
});
/** What the fields hold. The empty choices are gone after the check. */
export type DriverForm = z.input<typeof driverForm>;

/** The fields that a refusal of the API can be about. */
export const REFUSED_FIELDS = [
  'name',
  'phoneNumber',
  'emergencyContact',
  'licenseNumber',
  'licenseExpiresOn',
] as const;

/** A new driver starts in the person's own depot, if they have one. */
export const formOf = (driver?: Driver, ownDepot?: Depot | null): DriverForm => ({
  name: driver?.name ?? '',
  phoneNumber: driver?.phoneNumber ?? '',
  emergencyContact: driver?.emergencyContact ?? '',
  depot: driver ? depotChoice(driver.depot) : ownDepot ? depotChoice(ownDepot) : null,
  licenseType: driver?.license.type ?? '',
  licenseNumber: driver?.license.number ?? '',
  licenseExpiresOn: driver?.license.expiresOn ?? '',
  dayVehicle:
    driver?.assignment?.shift === 'day' ? vehicleChoice(driver.assignment.vehicle) : null,
  photo: null,
});

/** The photo has a request of its own. */
export const bodyOf = (form: DriverForm) => ({
  name: form.name,
  phoneNumber: form.phoneNumber,
  emergencyContact: form.emergencyContact || null,
  depotId: form.depot?.id,
  licenseType: form.licenseType,
  licenseNumber: form.licenseNumber,
  licenseExpiresOn: form.licenseExpiresOn,
  dayVehicleId: form.dayVehicle?.id ?? null,
});
export type DriverBody = ReturnType<typeof bodyOf>;
