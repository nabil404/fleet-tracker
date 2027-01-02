import { randomInt } from 'node:crypto';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { Logger } from '@nestjs/common';
import type { ErrorCode, ErrorParams, ErrorResponse } from '@tracker/types/errors';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@tracker/types/password';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from 'better-auth/api';
import { openAPI, organization, twoFactor } from 'better-auth/plugins';
import { z } from 'zod';
import type { AppConfig } from '@/config/config';
import type { Database } from '@/db/database';
import * as schema from '@/db/schema';
import { firstCompanyId } from '../company/memberships';
import { roles } from '../company/roles';
import type { Mailer } from '../mail/mail.service';
import { resetPasswordEmail, setUpAccountEmail } from '../mail/templates';
import { invalid, LOCK_S, toAuthErrorBody } from './auth-errors';
import { checkCurrentPassword } from './current-password';
import {
  brokenPasswordRules,
  currentHash,
  PASSWORD_REUSED,
  rememberPassword,
  wasPasswordUsed,
} from './password-policy';
import {
  clearSignInAttempts,
  countSignInAttempt,
  MAX_TRIES,
  signInTriesLeft,
} from './sign-in-attempts';
import { forgetTrustedDevices } from './trusted-devices';

const DAY_S = 24 * 60 * 60;
const SESSION_S = 30 * DAY_S;
const RESET_LINK_S = 30 * 60;
const optional = { required: false, input: false } as const;
/** On a member and an invitation. Null is every depot. See User in @tracker/types/users. */
const person = {
  depotIds: { type: 'string[]', ...optional },
  phoneNumber: { type: 'string', ...optional },
} as const;
export const IDLE_TIMEOUT_MS = 30 * 60_000;

export type AuthDependencies = {
  db: Database;
  settings: AppConfig['auth'];
  mailer: Mailer;
};

export type Auth = ReturnType<typeof createAuth>;

/**
 * Better Auth, at /api/v1/auth. People join by invitation only, so its own ways to
 * create an account or a company are closed. Its tables have no row-level security,
 * because it reads them before anyone knows the company.
 */
export function createAuth({ db, settings, mailer }: AuthDependencies) {
  const logger = new Logger('BetterAuth');

  return betterAuth({
    appName: 'Fleet Tracker',
    baseURL: settings.appUrl,
    basePath: '/api/v1/auth',
    secret: settings.secret,
    trustedOrigins: settings.trustedOrigins,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    logger: {
      level: 'warn',
      log: (level, message) => (level === 'error' ? logger.error(message) : logger.warn(message)),
    },
    onAPIError: {
      // Better Auth logs a wrong password as an error too. Only unexpected errors matter.
      onError: (error) => {
        if (!isAPIError(error) || error.statusCode >= 500) logger.error(error);
      },
    },
    // Set here because Better Auth otherwise turns it on only when NODE_ENV is production.
    rateLimit: { enabled: settings.rateLimit },
    advanced: {
      database: { generateId: 'uuid' },
      // The defaults, but Better Auth turns both checks off when it sees a test runner.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      // Cloudflare sets it for requests through the tunnel. Only this Mac can reach the
      // API any other way, and those requests share one limit.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    disabledPaths: [
      '/sign-up/email',
      '/organization/create',
      '/organization/delete',
      '/organization/get-invitation',
      '/organization/accept-invitation',
      '/organization/reject-invitation',
      '/organization/list-user-invitations',
      // These know nothing about depots, about who is suspended or removed, or that only the
      // owner manages admins. The lists would also show every member to every other one.
      '/organization/invite-member',
      '/organization/cancel-invitation',
      '/organization/list-invitations',
      '/organization/list-members',
      '/organization/get-full-organization',
      '/organization/get-active-member-role',
      '/organization/update-member-role',
      '/organization/remove-member',
      '/organization/leave',
      '/organization/update',
      '/organization/set-active',
      '/organization/list',
      '/organization/get-organization',
      '/organization/get-active-member',
      '/organization/has-permission',
      '/organization/check-slug',
      // Our own /me routes replace these. Better Auth's list sends session tokens and refuses a
      // session older than a day, and its password change turns an idle session into a kept one.
      '/change-password',
      '/update-user',
      '/list-sessions',
      '/revoke-session',
      '/revoke-sessions',
      '/revoke-other-sessions',
      // Setting up shows both of them, once.
      '/two-factor/get-totp-uri',
      '/two-factor/generate-backup-codes',
      // src/openapi.ts shows the document instead, where the Cloudflare tunnel cannot reach it.
      '/reference',
      '/open-api/generate-schema',
    ],
    verification: { storeIdentifier: 'hashed' },
    user: {
      additionalFields: { termsAcceptedAt: { type: 'date', required: false, input: false } },
    },
    session: {
      expiresIn: SESSION_S,
      // SessionController extends idle sessions. Better Auth would turn one into a
      // 30-day session after "Skip the code on this device".
      disableSessionRefresh: true,
      additionalFields: {
        idleTimeout: { type: 'boolean', ...optional },
        // The organization plugin's own field, which without `references` would be text.
        activeOrganizationId: {
          type: 'string',
          ...optional,
          references: { model: 'organization', field: 'id', onDelete: 'set null' },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      resetPasswordTokenExpiresIn: RESET_LINK_S,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        // Not awaited, so the answer takes no longer when the account exists.
        mailer.dispatch(
          currentHash(db, user.id).then((hash) => ({
            to: user.email,
            ...(hash ? resetPasswordEmail(url) : setUpAccountEmail(url)),
          })),
        );
      },
      onPasswordReset: async ({ user }) => {
        await rememberPassword(db, user.id);
        await clearSignInAttempts(db, user.email);
        await forgetTrustedDevices(db, user.id);
      },
    },
    plugins: [
      // Only for db:auth-schema, which fails on a reference to a table it does not know. It
      // writes an empty `files` into auth-schema.ts, and the real one in schema.ts replaces it.
      { id: 'files', schema: { files: { fields: {}, disableMigration: true } } },
      organization({
        roles,
        allowUserToCreateOrganization: false,
        disableOrganizationDeletion: true,
        schema: {
          member: {
            additionalFields: {
              ...person,
              suspendedAt: { type: 'date', ...optional },
              // Removing keeps the row, so that it can be undone.
              removedAt: { type: 'date', ...optional },
              lastActiveAt: { type: 'date', ...optional },
              // `references` makes it a uuid. The migration's key also checks the company.
              photoFileId: {
                type: 'string',
                ...optional,
                references: { model: 'files', field: 'id', onDelete: 'no action' },
              },
            },
          },
          invitation: {
            additionalFields: {
              ...person,
              name: { type: 'string', required: true, input: false },
            },
          },
        },
      }),
      twoFactor({
        trustDeviceMaxAge: 30 * DAY_S,
        backupCodeOptions: { customBackupCodesGenerate: recoveryCodes },
        accountLockout: { maxFailedAttempts: MAX_TRIES, durationSeconds: LOCK_S },
      }),
      openAPI(),
    ],
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            // Without "Keep me signed in" Better Auth asks for a one-day session.
            const idleTimeout =
              (session.idleTimeout as boolean | null | undefined) ??
              session.expiresAt.getTime() <= Date.now() + DAY_S * 1000;
            return {
              data: {
                ...session,
                idleTimeout,
                expiresAt: idleTimeout ? new Date(Date.now() + IDLE_TIMEOUT_MS) : session.expiresAt,
                activeOrganizationId:
                  session.activeOrganizationId ?? (await firstCompanyId(db, session.userId)),
              },
            };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const body: unknown = ctx.body;
        switch (ctx.path) {
          case '/sign-in/email': {
            const email = emailFrom(body);
            if (!email) return;
            const attempt = await countSignInAttempt(db, email);
            if (!attempt.allowed) throw locked(attempt.retryAfterSeconds);
            return;
          }
          case '/reset-password': {
            const { token, newPassword } = resetSchema.safeParse(body).data ?? {};
            if (!token || !newPassword) return;
            const { internalAdapter, password } = ctx.context;
            const link = await internalAdapter.findVerificationValue(`reset-password:${token}`);
            // Better Auth answers for a link that is wrong or out of date.
            if (!link || link.expiresAt < new Date()) return;
            await requireNewPassword(db, link.value, newPassword, password.verify);
            return;
          }
          // Better Auth checks the password again, but does not count the wrong tries.
          case '/two-factor/enable':
          case '/two-factor/disable': {
            const { password } = confirmSchema.safeParse(body).data ?? {};
            const session = await getSessionFromCtx(ctx);
            if (!password || !session) return;
            const checked = await checkCurrentPassword(db, session.user, password);
            if (checked === 'right') return;
            if (checked === 'wrong') {
              throw coded('FORBIDDEN', 'AUTH_WRONG_PASSWORD', 'The password is wrong');
            }
            throw locked(checked.retryAfterSeconds);
          }
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        const { returned } = ctx.context;
        const failed = isAPIError(returned) && returned.statusCode >= 400;

        if (ctx.path === '/sign-in/email') {
          const email = emailFrom(ctx.body);
          if (email && !failed) await clearSignInAttempts(db, email);
          if (email && failed && returned.body?.code === 'INVALID_EMAIL_OR_PASSWORD') {
            const triesLeft = await signInTriesLeft(db, email);
            // The status stays 401 here: Better Auth ignores a new one from this hook.
            if (triesLeft === 0) throw locked(LOCK_S, 'UNAUTHORIZED');
            throw coded('UNAUTHORIZED', 'AUTH_INVALID_CREDENTIALS', 'Wrong email or password', {
              triesLeft,
            });
          }
        }
        // Turned on again later, it asks for the code on every device.
        if (ctx.path === '/two-factor/disable' && !failed && ctx.context.session) {
          await forgetTrustedDevices(db, ctx.context.session.user.id);
        }
        // Redirects are APIErrors too, so only real failures get our error body.
        if (!failed || isEnveloped(returned.body)) return;
        throw new APIError(
          returned.status,
          { error: toAuthErrorBody(returned) },
          returned.headers,
          returned.statusCode,
        );
      }),
    },
  });
}

const resetSchema = z.object({
  token: z.string().optional(),
  newPassword: z.string().max(PASSWORD_MAX_LENGTH).optional(),
});

const confirmSchema = z.object({ password: z.string().max(PASSWORD_MAX_LENGTH) });

const emailFrom = (body: unknown) =>
  z.object({ email: z.email().max(320) }).safeParse(body).data?.email;

function coded(
  status: 'UNAUTHORIZED' | 'FORBIDDEN' | 'TOO_MANY_REQUESTS',
  code: ErrorCode,
  message: string,
  params: ErrorParams = {},
) {
  return new APIError(status, { error: { code, message, params } } satisfies ErrorResponse);
}

const locked = (
  retryAfterSeconds: number,
  status: 'UNAUTHORIZED' | 'TOO_MANY_REQUESTS' = 'TOO_MANY_REQUESTS',
) => coded(status, 'AUTH_ACCOUNT_LOCKED', 'Too many wrong passwords', { retryAfterSeconds });

const validationFailed = (fields: Parameters<typeof invalid>[0]) =>
  new APIError('BAD_REQUEST', { error: invalid(fields) });

async function requireNewPassword(
  db: Database,
  userId: string,
  password: string,
  verify: Parameters<typeof wasPasswordUsed>[3],
) {
  const broken = brokenPasswordRules(password);
  if (broken.length > 0) throw validationFailed({ newPassword: broken });
  if (await wasPasswordUsed(db, userId, password, verify)) {
    throw validationFailed({ newPassword: [PASSWORD_REUSED] });
  }
}

const isEnveloped = (body: unknown) => typeof body === 'object' && body !== null && 'error' in body;

/** Ten codes such as k3f9-x2mw-7qpa, without characters that look alike. */
function recoveryCodes(): string[] {
  const characters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const part = () =>
    Array.from({ length: 4 }, () => characters[randomInt(characters.length)]).join('');
  return Array.from({ length: 10 }, () => `${part()}-${part()}-${part()}`);
}
