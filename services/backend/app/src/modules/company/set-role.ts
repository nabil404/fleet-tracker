import { and, eq } from 'drizzle-orm';
import type { Database } from '@/db/database';
import { changeFleet } from '@/db/fleet-change';
import { member, organization, user } from '@/db/schema';
import { findDepotId, type PersonAccess } from './person-access';

/** Gives a person in the company another role and depot, which apply from their next request. */
export async function setRole(
  db: Database,
  { slug, email, role, depot }: PersonAccess & { slug: string; email: string },
): Promise<'changed' | 'no-company' | 'no-member' | 'is-owner' | 'no-depot'> {
  const [company] = await db.select().from(organization).where(eq(organization.slug, slug));
  if (!company) return 'no-company';
  // A fleet change, so that nobody removes the depot in the meantime.
  return changeFleet(db, company.id, async (tx) => {
    const [person] = await tx
      .select({ id: member.id, role: member.role })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(and(eq(member.organizationId, company.id), eq(user.email, email.toLowerCase())));
    if (!person) return 'no-member';
    // The company would be left without an owner.
    if (person.role === 'owner') return 'is-owner';
    const depotId = await findDepotId(tx, company.id, depot);
    if (depotId === undefined) return 'no-depot';
    await tx.update(member).set({ role, depotId }).where(eq(member.id, person.id));
    return 'changed';
  });
}
