import type { CompanyRole } from '@tracker/types/company';
import type { User, UserStatus } from '@tracker/types/users';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import { invitation, member, user } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import { depotsNamed } from '../depots/depots.service';

/** The members and the open invitations of a company, as one table with the same columns. */
export function peopleOf(tx: Transaction, companyId: string) {
  const members = tx
    .select({
      id: member.id,
      /** Null for an invitation. */
      userId: sql<string | null>`${member.userId}`.as('user_id'),
      name: user.name,
      email: user.email,
      phoneNumber: member.phoneNumber,
      role: sql<CompanyRole>`${member.role}`.as('role'),
      depotIds: member.depotIds,
      status:
        sql<UserStatus>`case when ${member.suspendedAt} is null then 'active' else 'suspended' end`.as(
          'status',
        ),
      joinedAt: sql<string | null>`${utc(member.createdAt)}`.as('joined_at'),
      lastActiveAt: sql<string | null>`${utc(member.lastActiveAt)}`.as('last_active_at'),
      twoStepOn: sql<boolean>`coalesce(${user.twoFactorEnabled}, false)`.as('two_step_on'),
      invitedBy: sql<string | null>`null::text`.as('invited_by'),
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, companyId), isNull(member.removedAt)));
  const invitations = tx
    .select({
      id: invitation.id,
      userId: sql<string | null>`null::uuid`.as('user_id'),
      name: invitation.name,
      email: invitation.email,
      phoneNumber: invitation.phoneNumber,
      role: sql<CompanyRole>`${invitation.role}`.as('role'),
      depotIds: invitation.depotIds,
      status:
        sql<UserStatus>`case when ${utc(invitation.expiresAt)} > now() then 'invited' else 'inviteExpired' end`.as(
          'status',
        ),
      joinedAt: sql<string | null>`null::timestamptz`.as('joined_at'),
      lastActiveAt: sql<string | null>`null::timestamptz`.as('last_active_at'),
      twoStepOn: sql<boolean>`false`.as('two_step_on'),
      invitedBy: sql<string | null>`${user.name}`.as('invited_by'),
    })
    .from(invitation)
    .innerJoin(user, eq(user.id, invitation.inviterId))
    .where(and(eq(invitation.organizationId, companyId), eq(invitation.status, 'pending')));
  return unionAll(members, invitations).as('people');
}

/** Better Auth's times have no zone. They are UTC. */
const utc = (
  column: typeof member.createdAt | typeof member.lastActiveAt | typeof invitation.expiresAt,
) => sql`${column} at time zone 'UTC'`;

export type PersonRow = Awaited<ReturnType<typeof selectPeople>>[number];
/** Only for the type of a row. */
const selectPeople = (tx: Transaction) => tx.select().from(peopleOf(tx, ''));

/** Adds the names of the depots. */
export async function toUsers(
  tx: Transaction,
  companyId: string,
  rows: PersonRow[],
): Promise<User[]> {
  const depots = await depotsNamed(tx, companyId, [
    ...new Set(rows.flatMap(({ depotIds }) => depotIds ?? [])),
  ]);
  return rows.map((row) => {
    const { id, name, email, phoneNumber, role, depotIds } = row;
    const person = {
      id,
      name,
      email,
      phoneNumber,
      role,
      depots: depotIds && depots.filter((depot) => depotIds.includes(depot.id)),
    };
    switch (row.status) {
      case 'invited':
      case 'inviteExpired':
        return { ...person, status: row.status, invitedBy: row.invitedBy! };
      case 'active':
      case 'suspended':
        return {
          ...person,
          status: row.status,
          joinedAt: new Date(row.joinedAt!).toISOString(),
          lastActiveAt: row.lastActiveAt && new Date(row.lastActiveAt).toISOString(),
          twoStepOn: row.twoStepOn,
        };
    }
  });
}
