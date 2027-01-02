import { mayManage } from '@tracker/types/access';
import type { Me } from '@tracker/types/company';
import type { User } from '@tracker/types/users';

/** What the signed-in admin may do with a user. The API has the same rules. */
export function rightsOver(me: Me, user: User) {
  // The two have different ids. Nobody else has the email.
  const isMe = me.user.email === user.email;
  const manages = mayManage(me.role, user.role);
  return {
    isMe,
    /** The name and phone number. */
    details: isMe || manages,
    /** The role, the depots, the invitation, and whether they can sign in. */
    access: !isMe && manages,
  };
}

/** Why there is nothing to change, as a key in users.json. */
export const lockKey = (user: User) => (user.role === 'owner' ? 'locked.owner' : 'locked.admin');

export const isInvited = ({ status }: User) => status === 'invited' || status === 'inviteExpired';
