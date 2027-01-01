import type { InvitedRole } from '@tracker/types/company';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { depots } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import { INVITED_ROLES } from './roles';

/** What a script gives a person. Without `depot` they may change every depot. */
export type PersonAccess = { role: InvitedRole; depot?: string };

/** The options of a script that gives someone a role. */
export const personAccessSchema = z
  .object({
    slug: z.string().min(1),
    email: z.email().toLowerCase(),
    role: z.enum(INVITED_ROLES),
    depot: z.string().min(1).optional(),
  })
  .refine(({ role, depot }) => role !== 'admin' || depot === undefined, {
    path: ['depot'],
    error: 'an admin always has every depot',
  });

/** The ID of the depot with this name, or null for every depot. Undefined when there is none. */
export async function findDepotId(
  tx: Transaction,
  companyId: string,
  name: string | undefined,
): Promise<string | null | undefined> {
  if (name === undefined) return null;
  const [depot] = await tx
    .select({ id: depots.id })
    .from(depots)
    .where(
      and(
        eq(depots.companyId, companyId),
        isNull(depots.removedAt),
        sql`lower(${depots.name}) = lower(${name})`,
      ),
    );
  return depot?.id;
}
