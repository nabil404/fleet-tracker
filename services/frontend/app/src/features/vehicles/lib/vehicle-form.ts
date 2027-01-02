import type { Depot } from '@tracker/types/depots';
import type { FleetVehicle, PaperKind } from '@tracker/types/vehicles';
import { z } from 'zod';
import i18n from '@/i18n';
import type { resources } from '@/i18n/resources';
import { depotChoice, onlyDepot, personChoice, type Choice } from '@/lib/choices';
import { problem as sharedProblem } from '@/lib/fleet-problems';
import { changesOf } from '@/lib/form';
import { trackerNumber } from '@/lib/tracker-number';
import { VEHICLE_TYPES } from './search';

type ProblemKey = keyof (typeof resources)['en']['vehicles']['problems'];
const problem = (key: ProblemKey) => ({ error: () => i18n.t(`vehicles:problems.${key}`) });

export const PAPER_KINDS = [
  'registration',
  'fitness',
  'insurance',
  'routePermit',
] as const satisfies PaperKind[];

const MAX_TONNES = 1000;
const MAX_KM = 10_000_000;

const text = (key: ProblemKey) => z.string().trim().min(1, problem(key));
const km = z
  .string()
  .trim()
  .refine((value) => value === '' || (/^\d+$/.test(value) && Number(value) <= MAX_KM), problem('km'));

export const vehicleForm = z
  .object({
    plate: text('plate'),
    type: z.enum(['', ...VEHICLE_TYPES]).refine((type) => type !== '', problem('type')),
    model: text('model'),
    capacityTonnes: z
      .string()
      .trim()
      .refine((value) => Number(value) > 0 && Number(value) <= MAX_TONNES, problem('capacity')),
    depot: z.custom<Choice | null>().refine((depot) => !!depot, problem('depot')),
    name: text('id'),
    dayDriver: z.custom<Choice | null>(),
    nightDriver: z.custom<Choice | null>(),
    papers: z.record(z.enum(PAPER_KINDS), z.string()),
    /** New scans. They go to the API after the rest is saved. */
    files: z.custom<Partial<Record<PaperKind, File>>>(),
    odometerKm: km,
    nextServiceKm: km,
    tracker: z.custom<Choice | null>(),
  })
  .refine(
    ({ odometerKm, nextServiceKm }) =>
      !odometerKm || !nextServiceKm || Number(nextServiceKm) >= Number(odometerKm),
    { path: ['nextServiceKm'], error: sharedProblem('serviceTooLow') },
  );
/** What the fields hold. The empty choices are gone after the check. */
export type VehicleForm = z.input<typeof vehicleForm>;

/** The fields that a refusal of the API can be about. */
export const REFUSED_FIELDS = [
  'plate',
  'model',
  'capacityTonnes',
  'name',
  'odometerKm',
  'nextServiceKm',
] as const;

const textOf = (value: number | null | undefined) => (value == null ? '' : String(value));
const numberOf = (value: string) => (value === '' ? null : Number(value));

/** A new vehicle starts in the person's own depot, if they have just one. */
export function formOf(vehicle?: FleetVehicle, ownDepots?: Depot[] | null): VehicleForm {
  const dates = PAPER_KINDS.map((kind) => [
    kind,
    vehicle?.papers.find((paper) => paper.kind === kind)?.expiresOn ?? '',
  ]);
  const { dayDriver, nightDriver, tracker } = vehicle ?? {};
  return {
    plate: vehicle?.plate ?? '',
    type: vehicle?.type ?? '',
    model: vehicle?.model ?? '',
    capacityTonnes: textOf(vehicle?.capacityTonnes),
    depot: vehicle ? vehicle.depot && depotChoice(vehicle.depot) : onlyDepot(ownDepots),
    name: vehicle?.name ?? '',
    dayDriver: dayDriver ? personChoice(dayDriver) : null,
    nightDriver: nightDriver ? personChoice(nightDriver) : null,
    papers: Object.fromEntries(dates) as VehicleForm['papers'],
    files: {},
    odometerKm: textOf(vehicle?.odometerKm),
    nextServiceKm: textOf(vehicle?.nextServiceKm),
    tracker: tracker ? { id: tracker.id, label: trackerNumber(tracker) } : null,
  };
}

const papersOf = (papers: VehicleForm['papers']) =>
  Object.fromEntries(
    PAPER_KINDS.map((kind) => [kind, papers[kind] || null]),
  ) as Record<PaperKind, string | null>;

/** The scans have requests of their own. */
export const bodyOf = (form: VehicleForm) => ({
  name: form.name,
  plate: form.plate,
  type: form.type,
  model: form.model,
  capacityTonnes: Number(form.capacityTonnes),
  depotId: form.depot?.id,
  dayDriverId: form.dayDriver?.id ?? null,
  nightDriverId: form.nightDriver?.id ?? null,
  papers: papersOf(form.papers),
  odometerKm: numberOf(form.odometerKm),
  nextServiceKm: numberOf(form.nextServiceKm),
  trackerId: form.tracker?.id ?? null,
});
export type VehicleBody = ReturnType<typeof bodyOf>;
export type VehicleChanges = Partial<Omit<VehicleBody, 'name' | 'papers'>> & {
  papers?: Partial<VehicleBody['papers']>;
};

/** What to send for an edit. Of the papers, too, only the dates that changed. */
export function vehicleChanges(before: VehicleForm, after: VehicleForm): VehicleChanges {
  // The ID never changes.
  const { papers, name: _, ...changes } = changesOf(bodyOf(before), bodyOf(after));
  return papers
    ? { ...changes, papers: changesOf(papersOf(before.papers), papersOf(after.papers)) }
    : changes;
}
