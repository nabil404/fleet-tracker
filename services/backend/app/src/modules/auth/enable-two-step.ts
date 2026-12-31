import { isAPIError } from 'better-auth/api';
import type { Auth } from './auth.config';

export type TwoStepSetup = { totpURI: string; backupCodes: string[] };

/**
 * Turns on two-step sign-in for a person who knows the password, until the app has a
 * screen for it. `readCode` shows the setup and returns a code from the authenticator app.
 */
export async function enableTwoStep(
  { api }: Pick<Auth, 'api'>,
  { email, password }: { email: string; password: string },
  readCode: (setup: TwoStepSetup) => Promise<string>,
): Promise<'enabled' | 'already-enabled' | 'wrong-password' | 'wrong-code'> {
  let cookie: string;
  try {
    const signedIn = await api.signInEmail({
      body: { email, password, rememberMe: false },
      returnHeaders: true,
    });
    if ('twoFactorRedirect' in signedIn.response) return 'already-enabled';
    cookie = cookieFrom(signedIn.headers);
  } catch (error) {
    if (isAPIError(error)) return 'wrong-password';
    throw error;
  }

  try {
    const setup = await api.enableTwoFactor({
      body: { password, method: 'totp' },
      headers: new Headers({ cookie }),
    });
    if (setup.method !== 'totp') throw new Error('Expected an authenticator app setup');
    const code = await readCode(setup);
    const verified = await api.verifyTOTP({
      body: { code },
      headers: new Headers({ cookie }),
      returnHeaders: true,
    });
    // Better Auth replaces the session once the code is right.
    cookie = cookieFrom(verified.headers) || cookie;
    return 'enabled';
  } catch (error) {
    if (isAPIError(error)) return 'wrong-code';
    throw error;
  } finally {
    await api.signOut({ headers: new Headers({ cookie }) });
  }
}

const cookieFrom = (headers: Headers) =>
  headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ');
