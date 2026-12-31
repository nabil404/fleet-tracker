import type { resources } from '@/i18n/resources';

export type Stop = keyof (typeof resources)['en']['auth']['stops'];

/** The stops on the route map for each journey. */
export const SIGN_IN_STOPS: readonly Stop[] = ['signIn', 'verifyCode', 'yourFleet'];
export const SESSION_STOPS: readonly Stop[] = ['signIn', 'session', 'yourFleet'];
export const INVITE_STOPS: readonly Stop[] = ['acceptInvite', 'yourFleet'];
export const RESET_STOPS: readonly Stop[] = ['requestLink', 'checkEmail', 'newPassword', 'signIn'];
