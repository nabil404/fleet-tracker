import { randomUUID } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import type { Database } from '@/db/database';
import { member, organization, user } from '@/db/schema';
import type { Auth } from '../auth/auth.config';
import { currentHash } from '../auth/password-policy';

export type NewCompany = { slug: string; name: string; ownerEmail: string; ownerName: string };

/**
 * Adds a company and an owner, who gets a link to choose a password. Safe to run again:
 * it renames a company that has the slug, and sends another link if there is no password.
 * A company has one owner, so it refuses when somebody else is.
 */
export async function createCompany(
  { db, auth }: { db: Database; auth: Pick<Auth, 'api'> },
  { slug, name, ownerEmail, ownerName }: NewCompany,
): Promise<{ companyId: string; linkSent: boolean } | 'has-owner'> {
  const email = ownerEmail.toLowerCase();
  const [other] = await db
    .select({ id: member.id })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(organization.slug, slug), eq(member.role, 'owner'), ne(user.email, email)));
  if (other) return 'has-owner';
  const { companyId, userId } = await db.transaction(async (tx) => {
    const [company] = await tx
      .insert(organization)
      .values({ id: randomUUID(), slug, name, createdAt: new Date() })
      .onConflictDoUpdate({ target: organization.slug, set: { name } })
      .returning();
    const [owner] = await tx
      .insert(user)
      // The link goes to this address, so only its owner can choose the password.
      .values({ id: randomUUID(), email, name: ownerName, emailVerified: true })
      .onConflictDoUpdate({ target: user.email, set: { email } })
      .returning();
    await tx
      .insert(member)
      .values({
        id: randomUUID(),
        organizationId: company.id,
        userId: owner.id,
        role: 'owner',
        createdAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [member.organizationId, member.userId],
        set: { role: 'owner', depotIds: null, suspendedAt: null, removedAt: null },
      });
    return { companyId: company.id, userId: owner.id };
  });

  if (await currentHash(db, userId)) return { companyId, linkSent: false };
  await auth.api.requestPasswordReset({ body: { email, redirectTo: '/reset-password' } });
  return { companyId, linkSent: true };
}
