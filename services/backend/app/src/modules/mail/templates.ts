import type { InvitedRole } from '@tracker/types/company';

export type MailContent = { subject: string; text: string; html: string };

export function resetPasswordEmail(url: string): MailContent {
  return render({
    subject: 'Reset your Fleet Tracker password',
    lines: ['Someone asked to reset the password for your account.'],
    button: 'Set New Password',
    url,
    footer:
      'The link works once, for 30 minutes. If this was not you, ignore this email and your password stays the same.',
  });
}

export function setUpAccountEmail(url: string): MailContent {
  return render({
    subject: 'Set up your Fleet Tracker account',
    lines: ['Your company is ready on Fleet Tracker. Choose a password to open it.'],
    button: 'Set Password',
    url,
    footer:
      'The link works once, for 30 minutes. If it is out of date, use "Forgot password?" on the sign-in page.',
  });
}

export const ROLE_NAMES: Record<InvitedRole, string> = {
  admin: 'Fleet Admin',
  manager: 'Transportation Manager',
  dispatcher: 'Dispatcher',
};

export function invitationEmail(invite: {
  url: string;
  companyName: string;
  inviterName: string;
  role: InvitedRole;
}): MailContent {
  return render({
    subject: `Join ${invite.companyName} on Fleet Tracker`,
    lines: [
      `${invite.inviterName} invited you to ${invite.companyName} as ${ROLE_NAMES[invite.role]}.`,
    ],
    button: 'Accept Invite',
    url: invite.url,
    footer: 'The link works once, for 7 days. If you did not expect this, ignore this email.',
  });
}

/** Tells the admins that one of them came, went or changed. */
export function adminsChangedEmail(change: {
  companyName: string;
  notice: string;
  url: string;
}): MailContent {
  return render({
    subject: `The Fleet Admins of ${change.companyName} changed`,
    lines: [change.notice],
    button: 'Open Users',
    url: change.url,
    footer: 'Every Fleet Admin gets this email. If you did not expect this, ask the Owner.',
  });
}

function render(mail: {
  subject: string;
  lines: string[];
  button: string;
  url: string;
  footer: string;
}): MailContent {
  const text = [...mail.lines, `${mail.button}: ${mail.url}`, mail.footer].join('\n\n');
  const paragraphs = mail.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
  const url = escapeHtml(mail.url);
  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#ebebec;color:#161616;font:15px/22px 'Helvetica Neue',Helvetica,Arial,sans-serif">
<div style="max-width:480px;margin:0 auto;padding:32px;background:#fff;border:1px solid #d9d9dc;border-radius:12px">
<p style="margin-top:0;font-weight:500">Fleet Tracker</p>
${paragraphs}
<p><a href="${url}" style="display:inline-block;padding:8px 16px;background:#dd7333;color:#0a0a0a;border-radius:4px;font-weight:500;text-decoration:none">${mail.button}</a></p>
<p style="font-size:13px;color:#5a5a5f">Or open this link:<br><a href="${url}" style="color:#a8480c;word-break:break-all">${url}</a></p>
<p style="margin-bottom:0;font-size:13px;color:#5a5a5f">${escapeHtml(mail.footer)}</p>
</div>
</body>
</html>`;
  // A line break in a name must not start a new mail header.
  return { subject: mail.subject.replace(/\s+/g, ' '), text, html };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
