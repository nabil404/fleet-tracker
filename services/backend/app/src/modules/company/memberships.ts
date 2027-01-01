import type { CompanyRole } from '@tracker/types/company';
import { and, asc, eq } from 'drizzle-orm';
import type { Database } from '@/db/database';
import { member, organization } from '@/db/schema';

/** The company, and what the person is in it. */
export type ActiveCompany = {
  id: string;
  name: string;
  role: CompanyRole;
  /** The only depot whose vehicles, drivers and trackers they may change. Null is every depot. */
  depotId: string | null;
};

/** The company a new session opens: the one the person joined first. */
export async function firstCompanyId(db: Database, userId: string): Promise<string | null> {
  const [row] = await db
    .select({ companyId: member.organizationId })
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt), asc(member.id))
    .limit(1);
  return row?.companyId ?? null;
}

/**
 * The session's company, if its user is still a member. The session alone is not
 * enough: it keeps its company after an owner removes the person.
 */
export async function activeCompany(
  db: Database,
  session: { userId: string; activeOrganizationId?: string | null },
): Promise<ActiveCompany | null> {
  if (!session.activeOrganizationId) return null;
  const [row] = await db
    .select({
      id: organization.id,
      name: organization.name,
      role: member.role,
      depotId: member.depotId,
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(
      and(
        eq(member.userId, session.userId),
        eq(member.organizationId, session.activeOrganizationId),
      ),
    );
  // A constraint in the migrations allows only our roles.
  return row ? { ...row, role: row.role as CompanyRole } : null;
}
