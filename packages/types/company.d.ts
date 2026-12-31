export type CompanyRole = 'owner' | 'dispatcher' | 'viewer';

/** GET /api/v1/me */
export type Me = {
  user: { id: string; name: string; email: string };
  company: { id: string; name: string };
  role: CompanyRole;
};

/** GET /api/v1/invitations/:token */
export type InvitationPreview = {
  companyName: string;
  inviterName: string;
  email: string;
  role: CompanyRole;
  /** The invited person must sign in to accept, instead of choosing a password. */
  hasAccount: boolean;
};
