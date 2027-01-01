import type { Depot } from './depots';

/** A company has one `owner`, who is an admin that can also manage the other admins. */
export type CompanyRole = 'owner' | 'admin' | 'manager' | 'dispatcher';
/** Nobody is invited as the owner. */
export type InvitedRole = Exclude<CompanyRole, 'owner'>;

/** GET /api/v1/me */
export type Me = {
  user: { id: string; name: string; email: string };
  company: { id: string; name: string };
  role: CompanyRole;
  /** The only depot they may change, or null for every depot. They see the others too. */
  depot: Depot | null;
};

/** GET /api/v1/invitations/:token */
export type InvitationPreview = {
  companyName: string;
  inviterName: string;
  email: string;
  role: InvitedRole;
  /** The invited person must sign in to accept, instead of choosing a password. */
  hasAccount: boolean;
};
