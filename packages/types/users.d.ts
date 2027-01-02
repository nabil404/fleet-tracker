import type { CompanyRole } from './company';
import type { Depot } from './depots';
import type { Page } from './pagination';

type Person = {
  /** Stays the same when the person accepts their invitation. */
  id: string;
  name: string;
  /** What they sign in with. It never changes. */
  email: string;
  phoneNumber: string | null;
  role: CompanyRole;
  /** The only depots they may change, by name. Null is every depot, as for every admin. */
  depots: Depot[] | null;
};

/** Someone who joined the company. A suspended person cannot open it. */
export type Member = Person & {
  status: 'active' | 'suspended';
  joinedAt: string;
  /** When they last used the app, to the minute. Null when that was never recorded. */
  lastActiveAt: string | null;
  twoStepOn: boolean;
};

/** Someone who did not accept yet. Their link works until it expires, and can be sent again. */
export type InvitedUser = Person & {
  status: 'invited' | 'inviteExpired';
  invitedBy: string;
};

export type User = Member | InvitedUser;
export type UserStatus = User['status'];

/** GET /api/v1/users */
export type UserList = Page<User> & {
  /** How many match the search, the role and the depot, whatever `show` says. */
  counts: {
    all: number;
    active: number;
    /** Also those whose link has expired. */
    invited: number;
    suspended: number;
  };
};
