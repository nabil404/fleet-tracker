import type { CompanyRole } from '@tracker/types/company';
import type { AppConfig } from '@/config/config';
import type { Mailer } from '../mail/mail.service';
import { invitationEmail } from '../mail/templates';
import { createInvitationToken } from './invitation-token';

/** The email is the only place where the whole link appears. */
export function sendInvitation(
  { mailer, settings }: { mailer: Mailer; settings: Pick<AppConfig['auth'], 'appUrl' | 'secret'> },
  invite: {
    id: string;
    email: string;
    role: CompanyRole;
    companyName: string;
    inviterName: string;
  },
): void {
  const token = createInvitationToken(invite.id, settings.secret);
  mailer.dispatch({
    to: invite.email,
    ...invitationEmail({ ...invite, url: `${settings.appUrl}/invite/${token}` }),
  });
}
