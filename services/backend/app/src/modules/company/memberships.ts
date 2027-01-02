import type { CompanyRole } from '@tracker/types/company';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Database } from '@/db/database';
import { member, organization } from '@/db/schema';

/** The company, and what the person is in it. */
export type ActiveCompany = {
  id: string;
  name: string;
  /** The person's own ID in the company, as in User of @tracker/types/users. */
  memberId: string;
  role: CompanyRole;
  /** The only depots whose vehicles, drivers and trackers they may change. Null is every depot. */
  depotIds: string[] | null;
};

/** Leaves out the members who are suspended or removed. Every check of access needs it. */
export const hasAccess = and(isNull(member.suspendedAt), isNull(member.removedAt));

/** The company a new session opens: the one the person joined first. */
export async function firstCompanyId(db: Database, userId: string): Promise<string | null> {
  const [row] = await db
    .select({ companyId: member.organizationId })
    .from(member)
    .where(and(eq(member.userId, userId), hasAccess))
    .orderBy(asc(member.createdAt), asc(member.id))
    .limit(1);
  return row?.companyId ?? null;
}

/**
 * The session's company, if its user is still a member who is not suspended. The session
 * alone is not enough: it keeps its company after an admin removes the person.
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
      memberId: member.id,
      role: member.role,
      depotIds: member.depotIds,
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(
      and(
        eq(member.userId, session.userId),
        eq(member.organizationId, session.activeOrganizationId),
        hasAccess,
      ),
    );
  // A constraint in the migrations allows only our roles.
  return row ? { ...row, role: row.role as CompanyRole } : null;
}
