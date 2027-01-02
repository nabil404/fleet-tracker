import type { InvitedRole } from '@tracker/types/company';
import { and, eq, gt } from 'drizzle-orm';
import type { Database } from '@/db/database';
import { invitation, organization, user } from '@/db/schema';
import type { Transaction } from '@/db/with-company';

export const INVITATION_MS = 7 * 24 * 60 * 60_000;

/** An invitation that can still be accepted, or undefined. */
export async function openInvitation(db: Database | Transaction, id: string) {
  const [row] = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      name: invitation.name,
      phoneNumber: invitation.phoneNumber,
      depotIds: invitation.depotIds,
      companyId: organization.id,
      companyName: organization.name,
      inviterName: user.name,
    })
    .from(invitation)
    .innerJoin(organization, eq(organization.id, invitation.organizationId))
    .innerJoin(user, eq(user.id, invitation.inviterId))
    .where(
      and(
        eq(invitation.id, id),
        eq(invitation.status, 'pending'),
        gt(invitation.expiresAt, new Date()),
      ),
    );
  // A constraint in the migrations allows only our roles.
  return row && { ...row, role: row.role as InvitedRole };
}
