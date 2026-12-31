import { randomUUID } from 'node:crypto';
import type { CompanyRole } from '@tracker/types/company';
import { and, asc, eq } from 'drizzle-orm';
import type { AppConfig } from '@/config/config';
import type { Database } from '@/db/database';
import { invitation, member, organization, user } from '@/db/schema';
import type { Mailer } from '../mail/mail.service';
import { INVITATION_MS } from './invitations';
import { sendInvitation } from './send-invitation';

/**
 * Invites someone from the command line, in the name of the company's first owner.
 * In the app, Better Auth's /organization/invite-member does the same for an owner.
 */
export async function inviteTeammate(
  tools: { db: Database; mailer: Mailer; settings: AppConfig['auth'] },
  { slug, email: address, role }: { slug: string; email: string; role: CompanyRole },
): Promise<'sent' | 'no-company' | 'no-owner' | 'already-member'> {
  const { db } = tools;
  const email = address.toLowerCase();
  const [company] = await db.select().from(organization).where(eq(organization.slug, slug));
  if (!company) return 'no-company';

  const people = await db
    .select({ id: user.id, name: user.name, email: user.email, role: member.role })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, company.id))
    .orderBy(asc(member.createdAt));
  if (people.some((person) => person.email === email)) return 'already-member';
  const owner = people.find((person) => person.role === 'owner');
  if (!owner) return 'no-owner';

  const id = randomUUID();
  await db.transaction(async (tx) => {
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
      expiresAt: new Date(Date.now() + INVITATION_MS),
      inviterId: owner.id,
    });
  });
  sendInvitation(tools, { id, email, role, companyName: company.name, inviterName: owner.name });
  return 'sent';
}
