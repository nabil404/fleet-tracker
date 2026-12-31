import { createHmac } from 'node:crypto';
import { sameSecret } from '@/common/utils/same-secret';

/**
 * Goes only into the invitation email. Members can list invitation IDs, so an ID alone
 * must not let them create an account in the invited person's name.
 */
export const createInvitationToken = (invitationId: string, secret: string) =>
  `${invitationId}.${sign(invitationId, secret)}`;

/** The invitation ID, or null when the token is not one of ours. */
export function readInvitationToken(token: string, secret: string): string | null {
  const [invitationId, signature = ''] = token.split('.');
  return sameSecret(signature, sign(invitationId, secret)) ? invitationId : null;
}

const sign = (invitationId: string, secret: string) =>
  createHmac('sha256', secret).update(`invitation:${invitationId}`).digest('base64url');
