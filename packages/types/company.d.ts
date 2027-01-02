import type { Depot } from './depots';

/** A company has one `owner`, who is an admin that can also manage the other admins. */
export type CompanyRole = 'owner' | 'admin' | 'manager' | 'dispatcher';
/** Nobody is invited as the owner. */
export type InvitedRole = Exclude<CompanyRole, 'owner'>;

/** GET /api/v1/me */
export type Me = {
  user: {
    id: string;
    name: string;
    email: string;
    phoneNumber: string | null;
    /** Changes with the photo. */
    photoUrl: string | null;
  };
  company: { id: string; name: string };
  role: CompanyRole;
  /** The only depots they may change, or null for every depot. They see the others too. */
  depots: Depot[] | null;
};

/** GET /api/v1/invitations/:token */
export type InvitationPreview = {
  companyName: string;
  inviterName: string;
  /** What the inviter called the person, who can change it. */
  name: string;
  email: string;
  role: InvitedRole;
  /** The invited person must sign in to accept, instead of choosing a password. */
  hasAccount: boolean;
};
