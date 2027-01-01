import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { AppConfig } from '@/config/config';
import type { Database } from '@/db/database';
import { changeFleet } from '@/db/fleet-change';
import { invitation, member, organization, user } from '@/db/schema';
import type { Mailer } from '../mail/mail.service';
import { INVITATION_MS } from './invitations';
import { findDepotId, type PersonAccess } from './person-access';
import { sendInvitation } from './send-invitation';

/** Invites someone from the command line, in the name of the company's owner. */
export async function inviteTeammate(
  tools: { db: Database; mailer: Mailer; settings: AppConfig['auth'] },
  { slug, email: address, role, depot }: PersonAccess & { slug: string; email: string },
): Promise<'sent' | 'no-company' | 'no-owner' | 'no-depot' | 'already-member'> {
  const { db } = tools;
  const email = address.toLowerCase();
  const [company] = await db.select().from(organization).where(eq(organization.slug, slug));
  if (!company) return 'no-company';

  const people = await db
    .select({ id: user.id, name: user.name, email: user.email, role: member.role })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, company.id));
  if (people.some((person) => person.email === email)) return 'already-member';
  const owner = people.find((person) => person.role === 'owner');
  if (!owner) return 'no-owner';

  const id = randomUUID();
  // A fleet change, so that nobody removes the depot in the meantime.
  const saved = await changeFleet(db, company.id, async (tx) => {
    const depotId = await findDepotId(tx, company.id, depot);
    if (depotId === undefined) return false;
    // An earlier link must stop working, because it can carry another role.
    await tx
      .update(invitation)
      .set({ status: 'canceled' })
      .where(
        and(
          eq(invitation.organizationId, company.id),
          eq(invitation.email, email),
          eq(invitation.status, 'pending'),
        ),
      );
    await tx.insert(invitation).values({
      id,
      organizationId: company.id,
      email,
      role,
      depotId,
      expiresAt: new Date(Date.now() + INVITATION_MS),
      inviterId: owner.id,
    });
    return true;
  });
  if (!saved) return 'no-depot';
  sendInvitation(tools, { id, email, role, companyName: company.name, inviterName: owner.name });
  return 'sent';
}
