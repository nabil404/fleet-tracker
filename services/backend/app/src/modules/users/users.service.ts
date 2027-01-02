import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { isAdmin, mayEdit } from '@tracker/types/access';
import type { CompanyRole, InvitedRole } from '@tracker/types/company';
import type { User, UserList } from '@tracker/types/users';
import { verifyPassword } from 'better-auth/crypto';
import { and, arrayContains, asc, count, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { CodedException } from '@/common/errors/coded.exception';
import { ValidationFailedException } from '@/common/errors/validation-failed.exception';
import { offsetOf } from '@/common/pagination/pagination';
import { CONFIG, type AppConfig } from '@/config/config';
import { countWhere } from '@/db/count-where';
import { DB, type Database } from '@/db/database';
import { changeFleet } from '@/db/fleet-change';
import { invitation, member, session, user } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import type { Auth } from '../auth/auth.config';
import { currentHash } from '../auth/password-policy';
import { clearSignInAttempts, countSignInAttempt } from '../auth/sign-in-attempts';
import { INVITATION_MS } from '../company/invitations';
import { hasAccess, type ActiveCompany } from '../company/memberships';
import { sendInvitation } from '../company/send-invitation';
import { refuseRemovedDepot, requireDepot } from '../depots/depots.service';
import { MailService } from '../mail/mail.service';
import { adminsChangedEmail, ROLE_NAMES } from '../mail/templates';
import { peopleOf, toUsers, type PersonRow } from './people';
import { requireMayChange, requireMayGive } from './user-rules';
import type { NewUser, UserChanges, UserQuery } from './user.schema';

type Actor = { id: string; userId: string; name: string; email: string; role: CompanyRole };
/** What a change did. `notice` tells every admin about a change to who the admins are. */
type Change = { id: string; notice?: string; invited?: boolean };

@Injectable()
export class UsersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly mailer: MailService,
    private readonly auth: AuthService<Auth>,
  ) {}

  /** By name. `show` chooses the tab, which the counts leave out. */
  list(companyId: string, query: UserQuery): Promise<UserList> {
    const { page, limit, q, role, depotId: depotIds, show } = query;
    return withCompany(this.db, companyId, async (tx) => {
      const people = peopleOf(tx, companyId);
      const found = and(
        q
          ? sql`strpos(lower(concat_ws(' ', ${people.name}, ${people.email})), lower(${q})) > 0`
          : undefined,
        role && inArray(people.role, role === 'admin' ? ['owner', 'admin'] : [role]),
        depotIds &&
          or(
            ...depotIds.map((id) =>
              id === 'all' ? isNull(people.depotIds) : arrayContains(people.depotIds, [id]),
            ),
          ),
      );
      const tabs = {
        active: eq(people.status, 'active'),
        invited: inArray(people.status, ['invited', 'inviteExpired']),
        suspended: eq(people.status, 'suspended'),
      };
      const tab = show && tabs[show];
      const rows = await tx
        .select()
        .from(people)
        .where(and(found, tab))
        .orderBy(asc(sql`lower(${people.name})`), asc(people.id))
        .limit(limit)
        .offset(offsetOf(query));
      const [{ total, ...counts }] = await tx
        .select({
          total: countWhere(tab),
          all: count(),
          active: countWhere(tabs.active),
          invited: countWhere(tabs.invited),
          suspended: countWhere(tabs.suspended),
        })
        .from(people)
        .where(found);
      return {
        data: await toUsers(tx, companyId, rows),
        pagination: { page, limit, total },
        counts,
      };
    });
  }

  get(companyId: string, id: string): Promise<User> {
    return withCompany(this.db, companyId, async (tx) => {
      const [found] = await toUsers(tx, companyId, [await requirePerson(tx, companyId, id)]);
      return found;
    });
  }

  invite(company: ActiveCompany, { email, name, ...access }: NewUser): Promise<User> {
    return this.change(company, async (tx, actor) => {
      const { role, depotIds } = access;
      requireMayGive(actor, role);
      await refuseTakenEmail(tx, company.id, email);
      await requireDepots(tx, company.id, role, depotIds);
      const id = randomUUID();
      await tx.insert(invitation).values({
        id,
        organizationId: company.id,
        inviterId: actor.userId,
        email,
        name,
        role,
        depotIds: depotIds && unique(depotIds),
        phoneNumber: access.phoneNumber ?? null,
        expiresAt: inOneWeek(),
      });
      const notice = isAdmin(role) ? `${actor.name} invited ${name} as a Fleet Admin.` : undefined;
      return { id, notice, invited: true };
    });
  }

  update(company: ActiveCompany, id: string, changes: UserChanges): Promise<User> {
    return this.change(company, async (tx, actor) => {
      const person = await requirePerson(tx, company.id, id);
      const { name, phoneNumber } = changes;
      const changesAccess = changes.role !== undefined || changes.depotIds !== undefined;
      requireMayChange(actor, person, changesAccess ? 'access' : 'details');
      let access: { role?: InvitedRole; depotIds?: string[] | null } = {};
      let notice: string | undefined;
      if (changesAccess) {
        // Nobody reaches this for the owner.
        const role = changes.role ?? (person.role as InvitedRole);
        requireMayGive(actor, role);
        // An admin has every depot, so a new one leaves the old depots behind.
        const depotIds =
          changes.depotIds === undefined && !isAdmin(role) ? person.depotIds : changes.depotIds;
        await requireDepots(tx, company.id, role, depotIds ?? null);
        access = { role, depotIds: depotIds ? unique(depotIds) : null };
        notice = roleNotice(actor.name, name ?? person.name, person.role, role);
      }
      if (person.userId === null) {
        await tx
          .update(invitation)
          .set({ name, phoneNumber, ...access })
          .where(eq(invitation.id, id));
      } else {
        // With nothing to set, an update is an error.
        if (name !== undefined) {
          await tx.update(user).set({ name }).where(eq(user.id, person.userId));
        }
        if (phoneNumber !== undefined || changesAccess) {
          await tx
            .update(member)
            .set({ phoneNumber, ...access })
            .where(eq(member.id, id));
        }
      }
      return { id, notice };
    });
  }

  /** Cancels an invitation, whose link then stops working. Signs out a member. */
  async remove(company: ActiveCompany, id: string): Promise<void> {
    await this.commit(company, async (tx, actor) => {
      const person = await requirePerson(tx, company.id, id);
      requireMayChange(actor, person, 'access');
      if (person.userId === null) {
        await tx.update(invitation).set({ status: 'canceled' }).where(eq(invitation.id, id));
      } else {
        await tx.update(member).set({ removedAt: new Date() }).where(eq(member.id, id));
        await signOut(tx, company.id, person.userId);
      }
      const what = person.userId === null ? 'cancelled the invitation of' : 'removed';
      return { id, notice: adminNotice(person.role, `${actor.name} ${what} ${person.name}`) };
    });
  }

  /** Undoes remove(). Someone who was suspended before still is. */
  restore(company: ActiveCompany, id: string): Promise<User> {
    return this.change(company, async (tx, actor) => {
      const [current] = await findPeople(tx, company.id, id);
      if (current) return { id };
      const person = await requireRemoved(tx, company.id, id);
      requireMayChange(actor, { id, role: person.role }, 'access');
      await refuseTakenEmail(tx, company.id, person.email);
      for (const depotId of person.depotIds ?? []) {
        await refuseRemovedDepot(tx, company.id, depotId);
      }
      if (person.joined) {
        await tx.update(member).set({ removedAt: null }).where(eq(member.id, id));
      } else {
        await tx.update(invitation).set({ status: 'pending' }).where(eq(invitation.id, id));
      }
      const notice = `${actor.name} undid the removal of ${person.name}`;
      return { id, notice: adminNotice(person.role, notice) };
    });
  }

  /** Signs the person out everywhere, until restoreAccess(). */
  suspend(company: ActiveCompany, id: string): Promise<User> {
    return this.change(company, async (tx, actor) => {
      const person = await requirePerson(tx, company.id, id);
      requireMayChange(actor, person, 'access');
      const userId = requireJoined(person);
      if (person.status === 'suspended') return { id };
      await tx.update(member).set({ suspendedAt: new Date() }).where(eq(member.id, id));
      await signOut(tx, company.id, userId);
      return { id, notice: adminNotice(person.role, `${actor.name} suspended ${person.name}`) };
    });
  }

  restoreAccess(company: ActiveCompany, id: string): Promise<User> {
    return this.change(company, async (tx, actor) => {
      const person = await requirePerson(tx, company.id, id);
      requireMayChange(actor, person, 'access');
      requireJoined(person);
      if (person.status === 'active') return { id };
      await tx.update(member).set({ suspendedAt: null }).where(eq(member.id, id));
      const notice = `${actor.name} restored the access of ${person.name}`;
      return { id, notice: adminNotice(person.role, notice) };
    });
  }

  /** The same link works again, for a week from now. */
  resendInvitation(company: ActiveCompany, id: string): Promise<User> {
    return this.change(company, async (tx, actor) => {
      const person = await requirePerson(tx, company.id, id);
      requireMayChange(actor, person, 'access');
      if (person.userId !== null) throw new ConflictException('This person has joined');
      // A depot can be removed once the invitation has expired.
      for (const depotId of person.depotIds ?? []) {
        await refuseRemovedDepot(tx, company.id, depotId);
      }
      await tx.update(invitation).set({ expiresAt: inOneWeek() }).where(eq(invitation.id, id));
      return { id, invited: true };
    });
  }

  async sendPasswordReset(company: ActiveCompany, id: string): Promise<void> {
    const email = await withCompany(this.db, company.id, async (tx) => {
      const actor = await requireActor(tx, company);
      const person = await requirePerson(tx, company.id, id);
      requireMayChange(actor, person, 'access');
      requireJoined(person);
      return person.email;
    });
    await this.auth.api.requestPasswordReset({ body: { email, redirectTo: '/reset-password' } });
  }

  /** Gives the company to another admin. The owner stays an admin. */
  async makeOwner(company: ActiveCompany, id: string, password: string): Promise<User> {
    await this.requirePassword(company, password);
    return this.change(company, async (tx, actor) => {
      // Of two transfers at once, the second finds that it no longer comes from the owner.
      if (!mayEdit(actor.role, 'admins')) throw roleNotAllowed();
      const person = await requirePerson(tx, company.id, id);
      requireMayChange(actor, person, 'access');
      if (person.role !== 'admin' || person.status !== 'active') {
        throw new ConflictException('Only an active fleet admin can become the owner');
      }
      // In this order, because a company never has two owners.
      await tx.update(member).set({ role: 'admin' }).where(eq(member.id, actor.id));
      await tx.update(member).set({ role: 'owner' }).where(eq(member.id, id));
      return { id, notice: `${actor.name} made ${person.name} the Owner.` };
    });
  }

  /** Wrong tries count as they do at sign-in, so an open browser does not help with guessing. */
  private async requirePassword(company: ActiveCompany, password: string): Promise<void> {
    const { userId, email } = await withCompany(this.db, company.id, (tx) =>
      requireActor(tx, company),
    );
    const attempt = await countSignInAttempt(this.db, email);
    if (!attempt.allowed) {
      const { retryAfterSeconds } = attempt;
      throw new CodedException(429, 'AUTH_ACCOUNT_LOCKED', 'Too many wrong passwords', {
        retryAfterSeconds,
      });
    }
    const hash = await currentHash(this.db, userId);
    if (!hash || !(await verifyPassword({ hash, password }))) {
      throw new CodedException(403, 'AUTH_WRONG_PASSWORD', 'The password is wrong');
    }
    await clearSignInAttempts(this.db, email);
  }

  private async change(
    company: ActiveCompany,
    work: (tx: Transaction, actor: Actor) => Promise<Change>,
  ): Promise<User> {
    return this.get(company.id, await this.commit(company, work));
  }

  /**
   * Makes a change, then sends its mail. A fleet change, so that nobody removes a depot or
   * changes the same person in the meantime. Returns the ID of who changed.
   */
  private async commit(
    company: ActiveCompany,
    work: (tx: Transaction, actor: Actor) => Promise<Change>,
  ): Promise<string> {
    const { change, actor, person, admins } = await changeFleet(this.db, company.id, async (tx) => {
      const actor = await requireActor(tx, company);
      const change = await work(tx, actor);
      const [person] = change.invited ? await findPeople(tx, company.id, change.id) : [];
      const admins = change.notice ? await adminEmails(tx, company.id) : [];
      return { change, actor, person, admins };
    });
    const settings = this.config.auth;
    if (person) {
      sendInvitation(
        { mailer: this.mailer, settings },
        {
          id: person.id,
          email: person.email,
          role: person.role as InvitedRole,
          companyName: company.name,
          inviterName: actor.name,
        },
      );
    }
    for (const to of admins) {
      const email = {
        companyName: company.name,
        notice: change.notice!,
        url: `${settings.appUrl}/users`,
      };
      this.mailer.dispatch({ to, ...adminsChangedEmail(email) });
    }
    return change.id;
  }
}

const unique = (ids: string[]) => [...new Set(ids)];
const inOneWeek = () => new Date(Date.now() + INVITATION_MS);

function findPeople(tx: Transaction, companyId: string, id: string): Promise<PersonRow[]> {
  const people = peopleOf(tx, companyId);
  return tx.select().from(people).where(eq(people.id, id));
}

async function requirePerson(tx: Transaction, companyId: string, id: string): Promise<PersonRow> {
  const [person] = await findPeople(tx, companyId, id);
  if (!person) throw noSuchUser();
  return person;
}

/** Returns the ID of their account, which an invited person does not have here yet. */
function requireJoined({ userId }: PersonRow): string {
  if (userId === null) throw new ConflictException('This person has not joined yet');
  return userId;
}

/** A removed member or a cancelled invitation. */
async function requireRemoved(tx: Transaction, companyId: string, id: string) {
  const [left] = await tx
    .select({ name: user.name, email: user.email, role: member.role, depotIds: member.depotIds })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, companyId), eq(member.id, id)));
  if (left) return { ...left, role: left.role as CompanyRole, joined: true };
  const [cancelled] = await tx
    .select({
      name: invitation.name,
      email: invitation.email,
      role: invitation.role,
      depotIds: invitation.depotIds,
    })
    .from(invitation)
    .where(
      and(
        eq(invitation.organizationId, companyId),
        eq(invitation.id, id),
        eq(invitation.status, 'canceled'),
      ),
    );
  if (!cancelled) throw noSuchUser();
  return { ...cancelled, role: cancelled.role as CompanyRole, joined: false };
}

/** The person who makes the change, as they are now. Their role can differ from the guard's. */
async function requireActor(tx: Transaction, company: ActiveCompany): Promise<Actor> {
  const [actor] = await tx
    .select({
      id: member.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      role: member.role,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.id, company.memberId), hasAccess));
  const role = actor?.role as CompanyRole | undefined;
  if (!role || !mayEdit(role, 'users')) throw roleNotAllowed();
  return { ...actor, role };
}

async function refuseTakenEmail(tx: Transaction, companyId: string, email: string) {
  const people = peopleOf(tx, companyId);
  const [taken] = await tx
    .select({ name: people.name })
    .from(people)
    .where(eq(sql`lower(${people.email})`, email.toLowerCase()));
  if (!taken) return;
  throw new CodedException(409, 'USER_EMAIL_TAKEN', 'Someone here has this email', {
    userName: taken.name,
  });
}

async function requireDepots(
  tx: Transaction,
  companyId: string,
  role: CompanyRole,
  depotIds: string[] | null,
): Promise<void> {
  if (depotIds === null) return;
  if (isAdmin(role)) {
    throw new ValidationFailedException({
      depotIds: [{ code: 'INVALID_INPUT', message: 'An admin always has every depot', params: {} }],
    });
  }
  for (const id of depotIds) await requireDepot(tx, companyId, id);
}

/** Ends the sessions that have this company open. */
async function signOut(tx: Transaction, companyId: string, userId: string): Promise<void> {
  await tx
    .delete(session)
    .where(and(eq(session.userId, userId), eq(session.activeOrganizationId, companyId)));
}

async function adminEmails(tx: Transaction, companyId: string): Promise<string[]> {
  const rows = await tx
    .select({ email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, companyId),
        inArray(member.role, ['owner', 'admin']),
        hasAccess,
      ),
    );
  return rows.map(({ email }) => email);
}

const adminNotice = (role: CompanyRole, text: string) =>
  isAdmin(role) ? `${text}, a Fleet Admin.` : undefined;

function roleNotice(actor: string, name: string, before: CompanyRole, now: InvitedRole) {
  if (isAdmin(before) === isAdmin(now)) return undefined;
  return isAdmin(now)
    ? `${actor} made ${name} a Fleet Admin.`
    : `${actor} changed the role of ${name} from Fleet Admin to ${ROLE_NAMES[now]}.`;
}

const noSuchUser = () => new NotFoundException('No such user');
const roleNotAllowed = () =>
  new CodedException(403, 'ROLE_NOT_ALLOWED', 'Your role does not allow this');
