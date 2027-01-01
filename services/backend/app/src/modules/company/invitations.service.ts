import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { InvitationPreview } from '@tracker/types/company';
import { hashPassword } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import { CodedException } from '@/common/errors/coded.exception';
import { CONFIG, type AppConfig } from '@/config/config';
import { DB, type Database } from '@/db/database';
import { account, invitation, member, session, user } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import { rememberPassword } from '../auth/password-policy';
import { clearSignInAttempts } from '../auth/sign-in-attempts';
import { readInvitationToken } from './invitation-token';
import { openInvitation } from './invitations';

export type NewPerson = { name: string; password: string };
type OpenInvitation = NonNullable<Awaited<ReturnType<typeof openInvitation>>>;

@Injectable()
export class InvitationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  async preview(token: string): Promise<InvitationPreview> {
    const invite = await openInvitation(this.db, this.idFrom(token));
    if (!invite) throw notValid();
    const { companyName, inviterName, email, role } = invite;
    const hasAccount = (await this.db.$count(user, eq(user.email, email))) > 0;
    return { companyName, inviterName, email, role, hasAccount };
  }

  /** Lets a person who is signed in with the invited email join the company. */
  async join(token: string, current: UserSession | null): Promise<void> {
    await this.accept(token, async (tx, invite) => {
      const [person] = await tx.select().from(user).where(eq(user.email, invite.email));
      if (!current || person?.id !== current.user.id) throw signInRequired();
      await tx
        .update(session)
        .set({ activeOrganizationId: invite.companyId })
        .where(eq(session.id, current.session.id));
      return person.id;
    });
  }

  /** Creates the invited person's account in the company. Returns their email. */
  async register(token: string, { name, password }: NewPerson): Promise<string> {
    const invite = await this.accept(token, async (tx, { email }) => {
      const userId = randomUUID();
      const created = await tx
        .insert(user)
        // The link was sent to this address, which proves that it is theirs.
        .values({ id: userId, email, name, emailVerified: true, termsAcceptedAt: new Date() })
        .onConflictDoNothing({ target: user.email })
        .returning();
      // A link alone must not open an account that somebody else already has.
      if (created.length === 0) throw signInRequired();
      await tx.insert(account).values({
        id: randomUUID(),
        userId,
        accountId: userId,
        providerId: 'credential',
        password: await hashPassword(password),
      });
      await rememberPassword(tx, userId);
      await clearSignInAttempts(tx, email);
      return userId;
    });
    return invite.email;
  }

  private accept(
    token: string,
    findPerson: (tx: Transaction, invite: OpenInvitation) => Promise<string>,
  ): Promise<OpenInvitation> {
    const id = this.idFrom(token);
    return this.db.transaction(async (tx) => {
      const invite = await openInvitation(tx, id);
      if (!invite) throw notValid();
      // Of two requests at once, the second waits here and then changes nothing.
      const claimed = await tx
        .update(invitation)
        .set({ status: 'accepted' })
        .where(and(eq(invitation.id, id), eq(invitation.status, 'pending')))
        .returning();
      if (claimed.length === 0) throw notValid();
      const userId = await findPerson(tx, invite);
      await tx
        .insert(member)
        .values({
          id: randomUUID(),
          organizationId: invite.companyId,
          userId,
          role: invite.role,
          depotId: invite.depotId,
          createdAt: new Date(),
        })
        .onConflictDoNothing({ target: [member.organizationId, member.userId] });
      return invite;
    });
  }

  private idFrom(token: string): string {
    const id = readInvitationToken(token, this.config.auth.secret);
    if (!id) throw notValid();
    return id;
  }
}

const notValid = () =>
  new CodedException(404, 'INVITATION_NOT_VALID', 'This invitation cannot be used');

const signInRequired = () =>
  new CodedException(403, 'INVITATION_SIGN_IN_REQUIRED', 'Sign in with the invited email first');
