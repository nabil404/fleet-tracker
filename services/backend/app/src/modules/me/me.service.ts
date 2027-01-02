import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  type StreamableFile,
} from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Me } from '@tracker/types/company';
import type { DeviceList, Security } from '@tracker/types/me';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { and, desc, eq, gt, ne } from 'drizzle-orm';
import { ValidationFailedException } from '@/common/errors/validation-failed.exception';
import { offsetOf, type PageRequest } from '@/common/pagination/pagination';
import { DB, type Database } from '@/db/database';
import { account, member, session as sessions, user } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import { requireCurrentPassword } from '../auth/current-password';
import {
  brokenPasswordRules,
  PASSWORD_REUSED,
  rememberPassword,
  wasPasswordUsed,
} from '../auth/password-policy';
import { forgetTrustedDevices } from '../auth/trusted-devices';
import type { ActiveCompany } from '../company/memberships';
import { depotsNamed } from '../depots/depots.service';
import { FilesService } from '../files/files.service';
import { deviceName } from './device-name';
import type { NewPassword, ProfileChanges } from './me.schema';

/** What the signed-in person may see and change of themselves, whatever their role. */
@Injectable()
export class MeService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly files: FilesService,
  ) {}

  get({ id: companyId, name, memberId, role, depotIds }: ActiveCompany): Promise<Me> {
    return withCompany(this.db, companyId, async (tx) => {
      const [{ photoFileId, ...person }] = await tx
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          phoneNumber: member.phoneNumber,
          photoFileId: member.photoFileId,
        })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(member.id, memberId));
      return {
        // `v` changes with the photo, so the browser may keep it.
        user: { ...person, photoUrl: photoFileId && `/api/v1/me/photo?v=${photoFileId}` },
        company: { id: companyId, name },
        role,
        depots: depotIds && (await depotsNamed(tx, companyId, depotIds)),
      };
    });
  }

  async update(
    company: ActiveCompany,
    userId: string,
    { name, phoneNumber }: ProfileChanges,
  ): Promise<Me> {
    await this.db.transaction(async (tx) => {
      // With nothing to set, an update is an error.
      if (name !== undefined) await tx.update(user).set({ name }).where(eq(user.id, userId));
      if (phoneNumber !== undefined) await updateMember(tx, company, { phoneNumber });
    });
    return this.get(company);
  }

  async setPhoto(company: ActiveCompany, bytes: Buffer): Promise<Me> {
    await this.files.save(company.id, bytes, 'photo', (tx, photoFileId) =>
      updateMember(tx, company, { photoFileId }),
    );
    return this.get(company);
  }

  async openPhoto(company: ActiveCompany): Promise<StreamableFile> {
    const [row] = await this.db
      .select({ photoFileId: member.photoFileId })
      .from(member)
      .where(eq(member.id, company.memberId));
    return this.files.open(company.id, row?.photoFileId);
  }

  removePhoto(company: ActiveCompany): Promise<void> {
    return updateMember(this.db, company, { photoFileId: null });
  }

  async security(userId: string): Promise<Security> {
    const [row] = await this.db
      .select({ twoStepOn: user.twoFactorEnabled, passwordChangedAt: account.updatedAt })
      .from(user)
      .leftJoin(account, and(eq(account.userId, user.id), eq(account.providerId, 'credential')))
      .where(eq(user.id, userId));
    return {
      passwordChangedAt: row.passwordChangedAt?.toISOString() ?? null,
      twoStepOn: row.twoStepOn ?? false,
    };
  }

  /** Signs out every other device. This one stays as it is, kept or not. */
  async changePassword(
    { user: { id: userId, email }, session }: UserSession,
    { currentPassword, newPassword }: NewPassword,
  ): Promise<void> {
    const broken = brokenPasswordRules(newPassword);
    if (broken.length > 0) throw new ValidationFailedException({ newPassword: broken });
    // Before the next check, which would otherwise tell an open browser about old passwords.
    await requireCurrentPassword(this.db, { id: userId, email }, currentPassword);
    if (await wasPasswordUsed(this.db, userId, newPassword, verifyPassword)) {
      throw new ValidationFailedException({ newPassword: [PASSWORD_REUSED] });
    }
    const password = await hashPassword(newPassword);
    await this.db.transaction(async (tx) => {
      await tx
        .update(account)
        .set({ password })
        .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
      await rememberPassword(tx, userId);
      await signOutOthers(tx, userId, session.id);
      await forgetTrustedDevices(tx, userId);
    });
  }

  /** This device first, then the last used. */
  async devices({ user, session }: UserSession, query: PageRequest): Promise<DeviceList> {
    const { page, limit } = query;
    const open = and(eq(sessions.userId, user.id), gt(sessions.expiresAt, new Date()));
    const rows = await this.db
      .select({
        id: sessions.id,
        userAgent: sessions.userAgent,
        lastActiveAt: sessions.updatedAt,
      })
      .from(sessions)
      .where(open)
      .orderBy(desc(eq(sessions.id, session.id)), desc(sessions.updatedAt), sessions.id)
      .limit(limit)
      .offset(offsetOf(query));
    return {
      data: rows.map(({ id, userAgent, lastActiveAt }) => ({
        id,
        ...deviceName(userAgent),
        lastActiveAt: lastActiveAt.toISOString(),
        current: id === session.id,
      })),
      pagination: { page, limit, total: await this.db.$count(sessions, open) },
    };
  }

  async signOutDevice({ user, session }: UserSession, id: string): Promise<void> {
    if (id === session.id) throw new ConflictException('Sign out instead');
    const ended = await this.db
      .delete(sessions)
      .where(and(eq(sessions.id, id), eq(sessions.userId, user.id)))
      .returning({ id: sessions.id });
    if (ended.length === 0) throw new NotFoundException('No such device');
  }

  signOutOtherDevices({ user, session }: UserSession): Promise<void> {
    return signOutOthers(this.db, user.id, session.id);
  }
}

async function updateMember(
  db: Database | Transaction,
  { memberId }: ActiveCompany,
  changes: { phoneNumber?: string | null; photoFileId?: string | null },
): Promise<void> {
  await db.update(member).set(changes).where(eq(member.id, memberId));
}

async function signOutOthers(
  db: Database | Transaction,
  userId: string,
  sessionId: string,
): Promise<void> {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, sessionId)));
}
